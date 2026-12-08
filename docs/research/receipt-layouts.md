# Pix 收据（comprovante）真实文本布局研究

研究日期：2026-12-07。目标：为 `POST /v1/ingest/receipt` 的解析器提供 14 家银行的真实标签、字段顺序、ID 标注方式、日期/金额格式、掩码格式与分享载体。

14 家覆盖：Nubank、Itaú、Bradesco、Banco do Brasil、Caixa、Santander、Inter、C6 Bank、Mercado Pago、PicPay、PagBank、Sicoob、Sicredi、BTG。

---

## 0. 方法与证据等级

每个样本都标注来源等级：

| 等级 | 含义 |
|---|---|
| **copied** | 从公开 PDF 的**文本层**直接 `pdftotext -layout` 提取；个人数据已替换，标签、顺序、分隔符逐字保留 |
| **ocr** | 从真实收据的**截图/图片 PDF** OCR 得到；保留可见标签与顺序，OCR 噪声在正文说明 |
| **reconstructed** | 无完整真实样本，依据多个独立来源的标签片段重建；行序按最可能的排列，风险在正文说明 |
| **app-model** | 银行 App 的 GraphQL/UI 数据模型（不是文档文本层），标签与字段顺序可信，但分享出的 PDF 排版可能不同 |

不采用合成/生成器项目作为布局证据（例如 `savioandre/Gerador-Comprovante-Pix`、`pixlyzer` 的 parser 注释、`bankaiapp/recognize.corpus.ts` 的“layouts aproximados”）。它们只用于旁证某个标签存在。

已安装/使用的工具：`poppler`（`pdftotext` 26.10.0、`pdftoppm`、`pdfinfo`）、`tesseract`（por 语言包）。均为系统已有，未新装。抓取脚本只写入 `/fast/scratch/pixhist/`。

### 关键实测：PDF 文本层是否存在

| 文件 | Producer | `pdftotext -layout` 字符数 | 结论 |
|---|---|---|---|
| PicPay 2024/2025 | pdfmake | 710 | 有文本层 |
| Bradesco（App，2026） | openhtmltopdf | 1059 | 有文本层 |
| Bradesco（Celular，2023） | iText 2.0.8 | 约 900 | 有文本层 |
| Caixa（Gerenciador） | — | 1148 | 有文本层 |
| Santander | — | 915 | 有文本层 |
| Sicoob（SISBR） | iText 2.1.7 | 1360 | 有文本层 |
| Itaú（Empresas，打印） | — | 9308（含整份公文） | 有文本层 |
| BB（SISBB，Chrome 打印） | Skia/PDF + iTextSharp | 大量 | 有文本层 |
| Nubank | — | 未取得官方 PDF 样本 | **未确认** |
| Inter / C6 / Mercado Pago / PagBank / BTG | — | 仅截图 OCR | **未确认**（按图片处理） |

来源：本地文件 `pdf/*.pdf` 的 `pdfinfo` 与 `pdftotext -layout` 实测；文件 URL 见各银行小节。

---

## 1. 跨行规律（先读这一节）

### 1.1 E2E 的标签矩阵（这是解析器最需要的东西）

| 银行 | 渠道/版式 | E2E 的标签 | 备注 |
|---|---|---|---|
| Nubank | App，PDF/分享 | `ID da transação:` | 在页脚，紧接在 `Nu Pagamentos S.A. - Instituição de Pagamento` 与 CNPJ 之后；**同一张收据里另有 `Identificador`（TxId），是陷阱** |
| Itaú | App PF | `ID da transação:` | 在 `Autenticação:` 之后、`Realizada em:` 之前 |
| Itaú | Empresas 打印版 | `ID da transação` | 标签单独一行，值在下一行 |
| Itaú | Sispag（PDF/截图） | `ID da transação:` | 值在下一行；`controle:` 是 15 位数字 |
| Bradesco | Celular（2019–2023） | `Número de Controle:` | 值就是 E2E，`E60746948…` |
| Bradesco | App（2026） | `Número de controle`: | 值就是 E2E；**`Identificador` 是 TxId，陷阱** |
| Bradesco | Confirmação de Operação | `Identificação:` | `N° de controle` 是 21 位数字（`000.000.000.000.000.000`），**不是 E2E** |
| BB | SISBB Empresas | `ID:` | 值 `E00000000…`（BB 的 ISPB 是 `00000000`） |
| BB | App（Comprovante BB） | `ID`（常见无冒号，值单独一行） | 也见 `EO0000000…` 这类 0/O 混淆 |
| Caixa | Gerenciador | `ID da transação:` | 值 `E00360305…` |
| Caixa | Internet Banking | `ID transação:` | 无 “da” |
| Caixa | App | `ID transação` | 无冒号、无 “da”；同一屏有 `Código da operação`、`Chave de segurança` 两个陷阱 |
| Santander | App/PDF | `ID/Transação` | 值 `E90400888…`；`Código de autenticação` 是 hash |
| Inter | App | `ID da transação` | 标签单独一行，值下一行；`E00416968…` |
| C6 | App | `ID da transação` | 与 `Código de autenticação` 并列（重建，见 §2.8） |
| Mercado Pago | App/PDF | `ID da transação Pix` | 与 `Código de autenticação`、`PSP`、`Total` 同页；`E10573521…` |
| PicPay | App PDF | `ID da transação` | 值**会被文本层换行拆成两行**（见 §2.10） |
| PagBank | App/PDF | `Código da transação Pix` | **同页另有 `Código da transação Pagbank`（UUID），陷阱** |
| Sicoob | SISBR | `ID/Transação` | 带斜杠；`E04079285…` |
| Sicoob | 旧/其他渠道 | `ID Transação` | `COMPROVANTE DE EFETIVAÇÃO DE PAGAMENTO PIX` 版式，见 §2.12 |
| Sicredi | App PDF | `ID da transação:` | 同页 `Autenticação Eletrônica:` 是**同一个 E2E 加点分隔**，陷阱 |
| BTG | App | `ID da transação` | 标签单独一行；`Código de autenticação` 是 hash；`E30306294…` |

来源：逐行见 §2 各银行；BCB 也确认“ID/transação”指 `EndtoEndID`（Banco Central, *Requisitos Mínimos para a Experiência do Usuário*, v7.3, 条款 14 注：<https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadeUsuario.pdf>，本地 `bcb.txt` 第 2316 行附近）。

### 1.2 E2E 的字符结构与断行

- 结构固定：`E` + 8 位 ISPB + `yyyyMMddHHmm`（UTC）+ 11 位自由字符。CONTRACT 的正则 `^[ED][0-9]{8}[0-9]{12}[A-Za-z0-9]{11}$` 与全部真实样本吻合。
- **前缀 ISPB 是“付款方 PSP”**，不是收据开出银行：
  - Nubank 收据显示 `E60746948…`（Bradesco），因为付款方在 Bradesco（<https://github.com/andreroggeri/pynubank/blob/master/pynubank/utils/mocked_responses/pix_receipt_screen.json>）。
  - C6 作为收款方的 BB 收据显示 `E00000000…`（BB），C6 的 ISPB `31872495` 只出现在 `INSTITUICAO:` 行（<third-party upload (URL withheld)>）。
  - 因此：**不能用 E2E 前缀反推账户 `ispb`，也不能用它识别收据是哪家银行开的**。
- **会被拆行**（实测）：
  - PicPay：`E22896431202411142255xxxxxxx` + 换行 + `xxxx`（<third-party upload (URL withheld)>）。
  - PicPay 2025：`E22896431202511041342xxx` + 换行 + `xxxxxxxx`（<third-party upload (URL withheld)>）。
  - Itaú Sispag PDF：标签 `ID da transação:` 与值分两行（<third-party upload (URL withheld)>）。
  - Sicredi：`ID da transação: E26408161202510022103xxxxxxxxxxx` 同一行（OCR 后仍一行）。
  - BB SISBB：`ID:` 与值同行或下一行，取决于打印宽度。
- **OCR 会混淆数字段**：BB 的 `E00000000…` 常被读成 `EO0000000…`；Inter 的 `E00416968…` 被读成 `EOO416968…`；BTG 的 `E30306294…` 被读成 `ES30306294…`。解析器应在标签命中后，把前 20 位（`E` 之后）的 `O/o/D/Q → 0`、`I/l/i → 1`、`S/s → 5`、`B → 8` 纠正，再套 CONTRACT 正则。

**E2E 排版（单行 vs 断行）**：

| 银行/版式 | 排版 | 处理建议 |
|---|---|---|
| Nubank | 单行（`ID da transação: E…`） | 直接匹配 |
| Itaú App | 单行（`ID da transação: E…`） | 直接匹配 |
| Itaú Empresas | 标签与值分两行 | 拼接下一行 |
| Itaú Sispag | 标签与值分两行 | 拼接下一行 |
| Bradesco 全部版式 | 单行 | 直接匹配 |
| BB SISBB | `ID:` 与值同一行或下一行（宽度相关） | 兼容两种 |
| BB App | 常见标签丢失，只剩孤立 `E…` 行 | 全文兜底扫描 |
| Caixa 全部版式 | 单行 | 直接匹配 |
| Santander | 单行（`ID/Transação` 下一行） | 兼容两种 |
| Inter | 标签一行、值下一行 | 拼接下一行 |
| C6 | 标签一行、值下一行（重建） | 拼接下一行 |
| Mercado Pago | 标签一行、值下一行 | 拼接下一行 |
| PicPay | **值被拆成两行**（28+4 或 24+8） | 拼接后校验 32 |
| PagBank | 标签一行、值下一行 | 拼接下一行 |
| Sicoob | 标签一行、值下一行 | 拼接下一行 |
| Sicredi | 单行 | 直接匹配 |
| BTG | 标签一行、值下一行 | 拼接下一行 |

### 1.3 日期、时间、金额格式

| 银行 | 日期 | 时间 | 金额 |
|---|---|---|---|
| Nubank | `09 AGO 2021`（大写、3 字母月） | `- 17:05:08` | `R$ 2,00` |
| Itaú App | `Realizado em 07/08/2026` | `às 08:45:39` | `R$ 2,00` |
| Itaú Empresas | `Data da transferência 04/07/2025` | 正文 `Efetuada em … às 12:12:31` | `R$ 15,00` |
| Itaú Sispag | `data da transferência: 27/09/2024` | `transação efetuada em 27/09/2024 às 16:19:13` | `R$ 5.000,00` |
| Bradesco | `17/04/2023` | `- 16:15:10`（同段） | `R$ 140,00` |
| BB SISBB | `16/01/2026` | `- 12:54:48` | `R$4.610,20`（**R$ 后无空格**） |
| BB App | `01/06/2025` | `às 18:51:53` | `R$ 24,00` |
| Caixa | `29/09/2026` | `às 10:32:19` | `R$ 218,09`；App 内有 `26,01`（无 R$） |
| Santander | `09/07/2024` | `- 17:04:10` | `R$ 5,00` |
| Inter | `Terça, 03/06/2025`（星期, dd/mm/yyyy） | `19h51`（**h 分隔**） | `R$ 58,00` |
| C6 | `Quinta-feira, 06 de fevereiro de 2025` | `, 15:51` | `R$ 1.500,00` |
| Mercado Pago | `Quarta-feira, 15 de Maio de 2024` | `as 12:00:20`（“as”无重音） | `R$ 0,01`（Pix 版无 “Valor” 标签） |
| PicPay | `14/nov/2024`（小写月缩写） | `- 19 55 32`（**冒号变空格**） | `R$ 150,00` |
| PagBank | `03/06/2025` | `às 18:00:24` | `R$ 27,00` |
| Sicoob | `01/11/2024` | `17:57:56`（头部）/ `Data/hora: 01/11/2024 17:41:55` | `R$ 1.592,99` |
| Sicredi | `02/10/2025` | `- 18:04:03` | `R$ 8.600,00` |
| BTG | `04 Jun. 2025`（月缩写带点） | `, 20:17:55` | `R$ 38,00` |

要点：
- 同一个 App 的不同渠道会换格式（Caixa 4 种、Itaú 4 种、Bradesco 4 种）。
- 金额必须同时接受 `R$ 1.234,56`、`R$1.234,56`、`R$ 1234,00`（无千分位）、`26,01`（无货币符号）。
- 时间必须接受 `HH:MM:SS`、`HH:MM`、`HHhMM`、`HH MM SS`。
- 日期必须接受 `dd/mm/yyyy`、`dd MMM yyyy`、`dd MMM. yyyy`、`dd/mmm/yyyy`、`Weekday, dd/mm/yyyy`、`Weekday, dd de Month de yyyy`、`dd de Month de yyyy`。

### 1.4 文档掩码格式

| 银行 | 掩码示例 | 说明 |
|---|---|---|
| 多数银行 | `***.123.456-**` | 星号 |
| Nubank | `•••.123.456-••` | **U+2022 bullet，不是星号**；CONTRACT 的 `***.123.456-**` 例子不覆盖它 |
| Sicoob | `**.**0.000/0000-**` | 前段全星，CNPJ |
| Bradesco | `*.000.000-**` / `**.**.000.000-**` | 长度可少一位 |
| Santander | `00.***.***/0000-0*` | 保留前后 |
| BTG | `***000.000-**`（OCR） | 点可能丢失 |
| Caixa App | 常见只显示 `***.***.***-**` | |
| PicPay | `***.000.000-**` | |
| Mercado Pago | `***.000.000-**` | |
| PagBank | `*** 000.000-**`（OCR 空格） | |
| Inter | `***000.000-**`（OCR 缺点） | |

**不要规范化对方文档**：CONTRACT 已规定 counterparty document “stored exactly as received”。若解析器为了比对而删标点，必须只用于 holder 判定，不写回。

### 1.5 分享载体：PDF 文本层 / 图片 / 纯文本

| 银行 | 分享形态（观察到/文档说明） | 证据 |
|---|---|---|
| Nubank | App 内“Comprovante”屏 + 分享；公开样本多为**截图**；PDF 是否文本层未确认 | pynubank 的 `pix_receipt_screen.json` 是 UI 数据；Scribd 多为其截图 |
| Itaú | **PDF，有文本层**（Empresas 打印/Sispag）；App PF 也是 PDF | `itau_sorocaba.pdf`、`inter_conaci.pdf`（实为 Itaú Sispag） |
| Bradesco | **PDF，有文本层**（iText/openhtmltopdf）；“BRADESCO CELULAR”为打印样式 | `bradesco_quixelo.pdf`、`bradesco_awsli.pdf` |
| BB | SISBB 打印页 **有文本层**（Skia/PDF）；App 版 PDF 有文本层 | `bb_siave.pdf`、`bb_goiasgas.pdf` |
| Caixa | Gerenciador **PDF 有文本层**；App 常见**图片 PDF**（需 OCR） | `caixa_pirapora.pdf`；`caixa_app2.pdf`（pdfmake，文本层为空） |
| Santander | **PDF，有文本层** | `santander_senac.pdf` |
| Inter | 公开样本为**截图**；官方帮助只说“PDF 2ª via” | ajuda.inter.co；数据集 OCR |
| C6 | 公开样本为**截图**；帮助页说可导出/分享 | ajuda.c6bank；Scribd 图片 |
| Mercado Pago | 公开样本为**PDF/截图**；Scribd 页面是图片 | Scribd 733112037 |
| PicPay | **PDF，有文本层**（pdfmake） | `picpay_2024.pdf`、`picpay_2025.pdf` |
| PagBank | 公开样本为**截图**（OCR） | 数据集 comprovante_021 |
| Sicoob | **PDF，有文本层**（iText） | `dosp.pdf` |
| Sicredi | 公开样本为 **PDF**（OCR 自 PDF/图片） | GERPED `sicredi_*.pdf` |
| BTG | 公开样本为**截图**（OCR） | 数据集 comprovante_010/073 |

**产品含义**：CONTRACT 目前只承诺“PDF text layer extracted; scanned images are not OCR'd”。这意味着 Inter/C6/PagBank/BTG/Nubank 的图片分享**无法入库**，除非客户端把截图先在手机端 OCR 成文字再 `text/plain` 推送。应在 README/`/v1/agent` 明确这一点。

### 1.6 邮件与通知

- BB SISBB 收据正文含 `Notificacao enviada em: 16/01/2026 - 12:54:49`，证明 BB 在交易后发送通知，但**收据样本没有邮件正文**（<third-party upload (URL withheld)>）。
- BCB 规定通知至少含“Nome do recebedor e valor da transação”（*Requisitos Mínimos*, 条款 13，本地 `bcb.txt` 第 2287 行：<https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadeUsuario.pdf>）。
- 未找到任何银行把**完整收据正文**作为邮件纯文本发送的可核实样本；公开流转的都是 App 导出的 PDF/图片。各银行的“e-mail de comprovante”多为附件 PDF 或仅通知（valor + recebedor）。这一条整体标为**未确认**（见 §3）。

逐家状态（“未见”= 没有取到可核实的邮件正文或通知正文，不代表银行一定不发）：

| 银行 | 邮件/通知证据 | 已知内容 |
|---|---|---|
| Nubank | 未见 | 收据页脚只有帮助/ouvidoria 文案 |
| Itaú | 未见 | 官方帮助只说明在 App/Internet Banking 查询与分享 |
| Bradesco | 未见 | 收据无通知行 |
| BB | **SISBB 收据有 `Notificacao enviada em:`** | 通知正文未取得；BCB 最低要求为 recebedor 名 + 金额 |
| Caixa | 未见 | 收据无通知行 |
| Santander | 未见 | 收据无通知行 |
| Inter | 未见 | 收据无通知行 |
| C6 | 未见 | 收据无通知行 |
| Mercado Pago | 未见 | 收据无通知行 |
| PicPay | 未见 | PDF 只有 SAC/Ouvidoria |
| PagBank | 未见 | 收据无通知行 |
| Sicoob | 未见 | 收据无通知行 |
| Sicredi | 未见 | 收据无通知行 |
| BTG | 未见 | 收据无通知行 |

官方帮助页（分享/导出路径，用于佐证 §1.5 的载体）：

- Itaú：<https://www.itau.com.br/atendimento-itau/para-voce/pagamentos-transferencias/como-consulto-meus-comprovantes-de-pagamentos-e-transferencias>
- Santander：<https://www.santander.com.br/blog/para-voce/comprovantes-de-pagamento/>
- Inter：<https://ajuda.inter.co/pix/como-emitir-o-comprovante-de-um-pix>
- C6：<https://ajuda.c6bank.com.br/s/article/Como-exportar-os-comprovantes-de-transa%C3%A7%C3%B5es-Pix-TED-TEF-e-boletos-pagos>
- Mercado Pago：<https://www.mercadopago.com.br/blog/salvar-conferir-comprovante-pagamento>
- PicPay：<https://meajuda.picpay.com/hc/pt-br/articles/360059089711-Como-acessar-comprovantes-no-extrato>
- PagBank：<https://faq.pagbank.com.br/duvida/como-consultar-o-comprovante-de-uma-transferencia/926>
- BB（验证器）：<https://comprovantes.apps.bb.com.br/>
- Sicoob（验证器）：<https://www.sicoob.com.br/web/sicoob/autenticidade-de-documentos>

---

## 2. 逐家银行布局

> 所有样本中的姓名、CPF/CNPJ、账号、金额、E2E 随机段均为虚构；标签、行序、分隔符、日期/金额格式来自注明的来源。E2E 保留真实 ISPB 与时间结构以便展示格式。

### 2.1 Nubank

**识别关键词**：`Comprovante de transferência`、`Nu Pagamentos S.A. - Instituição de Pagamento`、`CNPJ 18.236.120/0001-58`、紫色 `nu`。
**E2E 标签**：`ID da transação:`（页脚，通常一行；也见值单独一行）。
**陷阱**：`Dados gerais do pagamento` 块里的 `Identificador` 是 **TxId**，不是 E2E。
**日期**：`09 AGO 2021 - 17:05:08`（dd MMM yyyy - HH:MM:SS）。
**金额**：`Valor` 行，`R$ 2,00`。
**双方块**：`Origem`（Nome、CPF、Instituição、Agência、Conta、Tipo de conta）与 `Destino`（Nome、CPF、Instituição、Agência、Conta、Chave Pix）；两者之间是 `Dados gerais do pagamento`。pynubank 的 `pix_transfer_in_receipt` 顺序是 **Origem 在前、Destino 在后**；数据集的转出 OCR 样本里付款方信息出现在 Nubank 信息之前，但块标题被 OCR 丢弃，**无法据此确认转出收据的块顺序**（见 §3 第 2 条）。
**掩码**：`•••.123.456-••`（U+2022）。
**载体**：App 屏 + 分享；公开样本为截图。PDF 文本层**未确认**。

来源等级：**app-model**（GraphQL 响应，标签逐字）。来源：<https://github.com/andreroggeri/pynubank/blob/master/pynubank/utils/mocked_responses/pix_receipt_screen.json>；页脚与其他字段见真实 OCR <https://github.com/Davidamascen07/Projeto-extractor-ocr/blob/main/extrator-comprovantes-ocr/data/processed/comprovantes_estruturados.json>（comprovante_001.jpg）；该样本无法确认转出块顺序。

```text
NU
Comprovante de transferência
09 AGO 2021 - 17:05:08

Valor
R$ 2,00
Tipo de transferência
Pix

Descrição
Mensagem enviada via PIX

Origem
Nome
FULANO DE TAL
CPF
•••.123.456-••
Instituição
BCO BRADESCO S.A.
Agência
0123
Conta
45678-9
Tipo de conta
Conta corrente

Dados gerais do pagamento
Identificador
IdentificadorPixAqui

Destino
Nome
CICLANO DE TAL
CPF
•••.654.321-••
Instituição
Nu Pagamentos S.A. - Instituição de Pagamento
Agência
0001
Conta
55667788-9
Chave Pix
998.096.960-19

Nu Pagamentos S.A. - Instituição de Pagamento
CNPJ 18.236.120/0001-58

ID da transação: E18236120202608071200a1b2c3d4e5f

Estamos aqui para ajudar se você tiver alguma dúvida.
Me ajuda ⟶
Ouvidoria: 0800 887 0463 | ouvidoria@nubank.com.br (Atendimento das 8h às 18h em dias úteis).
```

### 2.2 Itaú（4 种版式）

**识别关键词**：`itaú`/`itaū`、`Comprovante de transferência`、`Comprovante de Pix`、`Dados de quem está pagando`、`Dados de quem está recebendo`、`Itaú Empresas na Internet`、`via SISPAG no app Itaú`、`SAC Itaú 0800 728 0728`。
**E2E 标签**：`ID da transação`（4 种版式一致）。
**陷阱**：`Autenticação`/`Autenticação no comprovante`（hash hex）、`Controle`/`controle`（15 位数字）、`Identificação no comprovante`（TxId/描述）。

#### 2.2.1 App PF（新版）

来源等级：**copied**。来源：`bb_goiasgas.pdf` 内嵌的 Itaú 收据（第 2 页），<third-party upload (URL withheld)>。

```text
Comprovante de Pix

R$ 2,00
       Realizado em 07/08/2026 às 08:45:39

De
FULANO DE TAL
CPF: ***.000.000-**
Instituição: ITAÚ UNIBANCO S.A

Para
CICLANO DE TAL
CPF: ***.000.000-**00
Instituição: BANCO DO BRASIL S.A.
Chave Pix: 00000000000000

Dados da transação
Autenticação: 345699C84D40E295DB1B5CE7FCEEF6CD27BBF5E4
ID da transação: E60701190202608071144xxxxxxxxxxx
Realizada em: Celular

Central de atendimento
Capitais e regiões metropolitanas: 4004 4828
Demais localidades: 0800 970 4828
SAC 24 horas: 0800 728 0728
Ouvidoria (dias úteis das 9h às 18h): 0800 570 0011
Canal para PcD auditiva ou de fala: 0800 722 1722
```

注意：`CPF: ***.000.000-**00` 这类尾部多出数字是真实文本层的现象（掩码与后续字符粘连），解析器必须在掩码后截断到 11/14 位或按可见字符判定。

#### 2.2.2 Empresas 打印版（PDF）

来源等级：**copied**。来源：<third-party upload (URL withheld)>（`itau_sorocaba.pdf`）。

```text
Comprovante de transferência

Dados de quem está pagando

Nome                                          FULANO DE TAL
CPF ou CNPJ                                   12.345.678/0001-90
Agência e conta                               0000/00000-0
Tipo de conta                                 CONTA_CORRENTE


Dados de quem está recebendo

Nome                                          CICLANO DE TAL
CPF ou CNPJ                                   98.765.432/0001-10
Instituição                                   BCO DO BRASIL S.A.
Agência e conta                               0000/00000000
Tipo de conta                                 CONTA_CORRENTE


Dados da transação

Valor                                         R$ 15,00
Data da transferência                         04/07/2025
Tipo de Pagamento                             PIX - pagamento instantâneo
Identificação no comprovante                  Reembolso do frete de junho


Autenticação no comprovante

000A0000F0EB00C000B000CF0000000DE0D0A00A


ID da transação

E60701190202507041512xxxxxxxxxxx


Controle

000000000000000

Efetuada em 04/07/2025 às 12:12:31 no Itaú Empresas na Internet
```

#### 2.2.3 Sispag（PDF / 截图）

来源等级：**copied**（PDF 文本层）。来源：<third-party upload (URL withheld)>（`inter_conaci.pdf`，实际是 Itaú Sispag，页脚为 SAC Itaú）。

```text
Comprovante de Transferência

dados do pagador
                nome do pagador: FULANO DE TAL
       CPF / CNPJ do pagador: 00.000.000/0000-00
                     agência/conta: 0000/00000 - 0
dados do recebedor
              nome do recebedor: CICLANO DE TAL
                                chave: 00000000000
     CPF / CNPJ do recebedor: ***.000.000-**
                          instituição: BCO BANESTES S A
dados da transação
                                 valor: R$ 5.000,00
            data da transferência: 27/09/2024
               tipo de pagamento: PIX TRANSFERENCIA
      mensagem ao recebedor:
identificação no comprovante: jeton
         identificação no extrato:
autenticação no comprovante:
F0000D0BC00000E00A0E0D00000D00B0FF00F0CA
ID da transação: E60701190202409271919xxxxxxxxxxx
controle:
00000000000000000
transação efetuada em 27/09/2024 às 16:19:13 via Sispag.
```

#### 2.2.4 App Sispag（截图）

来源等级：**ocr**。来源：数据集 `comprovante_158720.jpeg`，<https://github.com/Davidamascen07/Projeto-extractor-ocr/blob/main/extrator-comprovantes-ocr/data/processed/comprovantes_estruturados.json>。

```text
itaū
10 out. 2025, 13:46:23, via SISPAG no app Itaú
tipo de transferência
PIX TRANSFERENCIA
valor da transferência
R$ 158.720,00
de
FULANO DE TAL
agência 0000 - conta 00000-0
CPF/CNPJ 12.345.678/0001-85
para
CICLANO DE TAL
BANCO X S.A.
CPF/CNPJ 98.765.432/0001-16
chave pix@exemplo.com
ID da transação
E60701190202610101645xxxxxxxxxxx
controle
000000000000000
autenticação do comprovante
BED00C0EA0C00AB00DA0B0C0C000DB00A000DC00
Em caso de dúvidas, de posse do comprovante, contate
seu gerente ou a Central no 40901685 ...
```

### 2.3 Bradesco（4 种版式）

**识别关键词**：`bradesco`、`BRADESCO CELULAR`、`Comprovante Pix`、`Pix concluído`、`Comprovante de pagamento Pix`、`Confirmação de Operação`、`Dados de quem pagou`、`Dados de quem recebeu`、`Dados da Transação`、`Dados do pagamento`。
**E2E 标签**：`Número de Controle` / `Número de controle` / `Identificação`（仅 Confirmação de Operação）。
**陷阱**：`Identificador`（TxId，App 版）、`N° de controle` 21 位数字（Confirmação de Operação）、`Autenticação`（hash 分行）。

#### 2.3.1 App 2026（PDF 文本层）

来源等级：**copied**。来源：<third-party upload (URL withheld)>。

```text
Comprovante de pagamento Pix
27/01/2026 - 11:42:37


                                                     Valor: R$ 55,05


Dados de quem recebeu

Nome: CICLANO DE TAL

CPF/CNPJ: 00.000.000/0000-00

Instituição: CAIXA ECONOMICA FEDERAL


Dados do pagamento

Tipo: Pix

Valor: R$ 55,05

Identificador: 00

Data do débito: 27/01/2026 - 11:42:35

Número de controle: E60746948202601271442xxxxxxxxxxx


Dados de quem pagou

Nome: FULANO DE TAL

CPF: ***.000.000-**


Esta transação foi feita via App Bradesco

                                                        Autenticação
   YCXtjmiw yQphDT00 rkqmB?C* @Ts0Wax0 KnuoQ?gg ...
```

#### 2.3.2 BRADESCO CELULAR（2019–2023，PDF 文本层）

来源等级：**copied**。来源：<third-party upload (URL withheld)>。

```text
Recomendamos a impressão desse Comprovante
Para tanto, utilize a opção da impressão de seu dispositivo

Comprovante Pix

Data e Hora: 17/04/2023 - 16:15:10
Número de Controle: E60746948202304171912xxxxxxxxxxx

Dados de quem pagou
Nome: FULANO DE TAL
CPF: ***.000.000-**
Instituição: Bradesco S/A

Dados da Transação
Valor: R$ 140,00
Data e Hora: 17/04/2023 - 16:13:15
Debitar da: Conta-Poupança

Dados de quem recebeu
Nome: CICLANO DE TAL
CPF: ***.000.000-**
Instituição: ITAÚ UNIBANCO S.A.
Chave: 000.000.000-00

Transação concluída pelo BRADESCO CELULAR

                                         AUTENTICAÇÃO
   nFAs*R0g LDTGgtYk cuvoTuYw Rx#*kzA0 ...
```

#### 2.3.3 “Pix concluído”（2025，OCR）

来源等级：**ocr**。来源：GERPED-Plus 数据集 `comp 3700.pdf`，<https://github.com/ericoneto1405/GERPED-PLUS/blob/main/data/comprovantes_dataset.jsonl>。

```text
Recomendamos a impressão desse Comprovante
Para tanto, utilize a opção da impressão de seu dispositivo
bradesco
Data e Hora: 01/10/2025 - 17:12:47
Pix concluído
Número de Controle: E60746948202510012012xxxxxxxxxxx
Dados de quem pagou
Nome: FULANO DE TAL
***
CPF: *.000.000-**
Instituição: Bradesco S/A
Dados da Transação
Valor: R$ 3700,00
Data e Hora: 01/10/2025 17:12:40
Debitar da: Conta-Corrente
Dados de quem recebeu
Nome: CICLANO DE TAL
CNPJ 00000000000000
Instituição: STONE IP S.A.
Chave: pix@exemplo.com
Transação concluída pelo BRADESCO CELULAR
AUTENTICAÇÃO
JahCS0H0 uZsKK0yK ...
```

#### 2.3.4 Confirmação de Operação（旧企业版，OCR）

来源等级：**ocr**。来源：GERPED `comp 7000.pdf`，同上。

```text
Confirmação de Operação
Transferir
Data da operação: 23/09/2025 - 16h56
N° de controle: 000.000.000.000.000.000
Conta: Agência: 0000 | Conta: 0000000-0
Empresa: FULANO COMERCIO LTDA
Dados de quem
recebeu
Nome: CICLANO DE TAL
CPF/CNPJ: 00.000.000/0000-00
Instituição Destino: STONE IP S.A.
Chave: pix@exemplo.com
Agência: 1
Conta: 00000000-0
Dados da Transferência
Valor: R$ 7.000,00
Descrição:
Identificação: E60746948202509231956xxxxxxxxxxx
Documento: 0
Debitado da: Conta poupanca
Instituição Origem: BANCO BRADESCO S.A.
```

### 2.4 Banco do Brasil（2 种版式）

**识别关键词**：`SISBB - SISTEMA DE INFORMACOES BANCO DO BRASIL`、`AUTENTICACAO SISBB`、`Comprovante BB`、`Esse é o novo comprovante do Banco do Brasil`。
**E2E 标签**：`ID:`（SISBB）/ `ID`（App）。
**陷阱**：`DOCUMENTO:`、`AUTENTICACAO SISBB:`、`Número de Controle`（无）。

#### 2.4.1 SISBB 企业版（PDF 文本层）

来源等级：**copied**。来源：<third-party upload (URL withheld)>。

```text
SISBB - SISTEMA DE INFORMACOES BANCO DO BRASIL
16/01/2026 -   AUTOATENDIMENTO      - 13.30.49
1396X01396                                0001
              Comprovante Pix

CLIENTE: FULANO DE TAL
AGENCIA: 0000-X CONTA:         00.000-0
================================================
SOBRE A TRANSACAO
------------------------------------------------
ID:              E00000000202601161412xxxxxxxxxxx
CNPJ DO PAGADOR:               00.000.000/0000-00
VALOR:                                  R$4.610,20
TARIFA:                                    R$10,00
DATA:                       16/01/2026 - 12:54:48
DESCRICAO:               Vale Alimentacao Janeiro
------------------------------------------------
PAGO PARA: CICLANO DE TAL
CNPJ: 0.000.000/0000-00
CHAVE PIX: financeiro@exemplo.com.br
INSTITUICAO: 24048910 CC CREDINTER
AGENCIA: 0000 - CONTA: 00000000000000000000
TIPO DE CONTA: Conta Corrente
------------------------------------------------
Notificacao enviada em: 16/01/2026 - 12:54:49
================================================
DOCUMENTO: 000000
AUTENTICACAO SISBB:         0.BFF.00C.0FC.0CF.0D0
================================================
...
Transação efetuada com sucesso por: JF000000 FULANO DE TAL.
```

#### 2.4.2 App “Comprovante BB”（碎片真实文本）

来源等级：**ocr**（数据集）+ **copied**（搜索返回的 PDF 片段，字段顺序一致）。来源：<https://github.com/Davidamascen07/Projeto-extractor-ocr/blob/main/extrator-comprovantes-ocr/data/processed/comprovantes_estruturados.json>（comprovante_027.jpg）；字段顺序旁证见 <third-party upload (URL withheld)>（签名 URL，可能过期）。

```text
Comprovante BB

R$ 24,00

01/06/2025 às 18:51:53

Pix Enviado

Recebedor

Nome
CICLANO DE TAL
CPF
***.000.000-**
Agência
0001
Conta
0000000
Instituição
00694877 COOP SICOOB EXECUTIVO LTDA
Tipo de conta
Conta Corrente
Chave Pix
00000000000

Pagador

Nome
FULANO DE TAL
CPF
***.000.000-**
Conta
00000-0
Instituição
00000000 BCO DO BRASIL SA

Informações adicionais

ID
E00000000202506012151xxxxxxxxxxx

Documento: 000000000000000
Autenticação SISBB: 0.00A.C00.00F.000.000
Notificação enviada em: 01/06/2025 às 18:51:54

Central de Relacionamento:
4004 0001 Capitais e regiões metropolitanas.
0800 729 0001 Demais localidades.
SAC: 0800 729 0722.
Ouvidoria: 0800 729 5678.
...

Esse é o novo comprovante do Banco do Brasil.
```

注意：App 版的 `ID` 标签在 OCR 中可能完全丢失，只剩一行 `E00000000…`。解析器应对“孤立的 32 字符 E 串”兜底。

### 2.5 Caixa（3 种版式）

**识别关键词**：`CAIXA`、`Comprovante de Transação Pix`、`Comprovante de Pix enviado`、`Pix realizado com sucesso!`、`Via Gerenciador CAIXA`、`Via Internet Banking CAIXA`、`Alô CAIXA`。
**E2E 标签**：`ID da transação:`（Gerenciador）/ `ID transação:`（IB）/ `ID transação`（App）。
**陷阱**：`Identificador`（TxId）、`Código da operação`（11 位）、`Chave de segurança`（16 位）。

#### 2.5.1 Gerenciador（PDF 文本层）

来源等级：**copied**。来源：<third-party upload (URL withheld)>。

```text
29/09/2026

Comprovante de Transação Pix

Via Gerenciador CAIXA

Detalhes do pagamento


  ID da transação:     E00360305202609291330xxxxxxxxxxx

  Situação:      EFETIVADA         Data e Hora:   29/09/2026 às 10:32:19

  Valor Original:     R$ 218,09      Valor Atualizado:   R$ 218,09

  Detalhes:      Monitor Brazil PC BPC00WE00B Processo 0000000


Origem


  Nome:      FULANO DE TAL

  CNPJ:      00.000.000/0000-00

  Instituição:    CAIXA ECONOMICA FEDERAL


Destino


  Nome:      CICLANO DE TAL

  CNPJ:      10.573.521/0001-91

  Instituição:    MERCADO PAGO

  Chave Pix:      10573521000191


                                                   Código da operação:     00000000000

                                                   Chave de segurança:     LE0AQ0QWR00APREM


Caso tenha dúvidas ou não reconheça esta transação, entre em contato com o Alô CAIXA e informe o ID Transação presente neste comprovante.
```

#### 2.5.2 App（图片 PDF，OCR）

来源等级：**ocr**。来源：<third-party upload (URL withheld)>（`caixa_app2.pdf`，pdfmake，无文本层）。

```text
CAIXA

Comprovante de Pix

Pix enviado

05/12/2026

Valor
R$ 18,99

Recebedor
Nome
CICLANO DE TAL
CPF
***.***.***-**
Instituição
STONE PAGAMENTOS S.A.

Pagador
Nome
FULANO DE TAL
CPF
***.***.***-**
Instituição
CAIXA ECONÔMICA FEDERAL

Dados da transação
Situação
Efetivado
ID transação
E00360305202612051541xxxxxxxxxxx
Chave de segurança
HNX0UYPTG0SYGQ0000T
Chave Pix
(00) 00000-0000

Em caso de dúvidas, entre em contato através dos nossos canais de atendimento e informe o ID da transação presente neste comprovante.
Alô CAIXA: 4004 0104 ...
```

#### 2.5.3 Internet Banking（文本片段）

来源等级：**copied**（搜索返回的 PDF 文本片段）。来源：<third-party upload (URL withheld)>（扫描件，`pdftotext` 为空；片段来自搜索引擎对该 PDF 的抽取）。

```text
Comprovante de Pix enviado
CAIXA   Via Internet Banking CAIXA
...
Valor: R$ 1.984,88
Data/Hora: 05/08/2022 - 09:45:33
Descrição: NOTA FISCAL 21601 - ...
ID transação: E00360305202208050912xxxxxxxxxxx
Código da operação: 000000000
...
```

注：搜索引擎返回的原始片段为 `E00360305202208050912x: xxxxxxxxxxx`（33 字符，含冒号），疑为排版/抽取异常；此处用 32 位虚构值展示，Caixa 的真实 E2E 仍应为 32 位。

### 2.6 Santander（2 种版式）

**识别关键词**：`Comprovante do Pix`、`Comprovante do Pagamento`、`Valor pago`、`Dados do recebedor`、`Dados do pagador`、`ID/Transação`、`Código de autenticação`、`Central de Atendimento Santander`。
**E2E 标签**：`ID/Transação`。
**陷阱**：`Código de autenticação`（hex）。

#### 2.6.1 App/PDF 新版（PDF 文本层）

来源等级：**copied**。来源：<third-party upload (URL withheld)>。

```text
Comprovante do Pix
09/07/2024 - 17:04:10


Valor pago
R$ 5,00

Forma de pagamento
Ag 0000 Cc 0000000-0

Dados do recebedor

Para
CICLANO DE TAL

CNPJ
00.***.***/0000-0*

Chave
00.***.***/0000-0*

Instituição
CAIXA ECONOMICA FEDERAL

Dados do pagador

De
FULANO DE TAL

CPF
***.000.000-**

Instituição
BCO SANTANDER (BRASIL) S.A.

ID/Transação
E90400888202407092003xxxxxxxxxxx

Comprovante do Pix                             1/2
Data e hora da transação
09/07/2024 - 17:04:10

Código de autenticação
00D0D0FA0BEE00F00000000

Central de Atendimento Santander
4004-3535 (Capitais e Regiões Metropolitanas)
0800-702-3535 (Demais Localidades)
SAC 0800-762-7777
Ouvidoria 0800-726-0332
```

#### 2.6.2 旧版 “Comprovante do Pagamento”（OCR）

来源等级：**ocr**（搜索片段）。来源：<third-party upload (URL withheld)>。

```text
Comprovante do Pagamento
0000000A00 - 10:02:10
Valor pago R$ 19.500,00
Forma de pagamento
Ag 0000 Cc 0000000-0
Dados do recebedor
Para
Municipio De ...
CNPJ 00.***.***/0000-0*
Chave
00.***.***/0000-0*
Instituição ...
```

### 2.7 Inter

**识别关键词**：`inter`（小写 logo）、`Pix enviado`、`Sobre a transação`、`Quem recebeu`、`Quem pagou`、`Banco Inter S.A.`。
**E2E 标签**：`ID da transação`（标签单独一行，值下一行）。
**陷阱**：无同名陷阱；`Horário` 用 `19h51`。
**日期**：`Data do pagamento Terça, 03/06/2025`（星期, dd/mm/yyyy）。
**时间**：`Horário 19h51`。
**金额**：标题下直接 `R$ 58,00`（无 “Valor” 标签）。
**双方块**：`Quem recebeu`（Nome、CPF/CNPJ、Instituição）与 `Quem pagou`（Nome、CPF/CNPJ、Instituição），顺序是**先 recebeu 后 pagou**。
**掩码**：`***000.000-**`（OCR 可能缺点）。
**载体**：截图/图片（未见文本层 PDF）。

来源等级：**ocr**（4 份独立样本一致）。来源：<https://github.com/Davidamascen07/Projeto-extractor-ocr/blob/main/extrator-comprovantes-ocr/data/processed/comprovantes_estruturados.json>（comprovante_015/023/049/084.jpg）。

```text
ainter

Pix enviado

R$ 58,00

Sobre a transação
Data do pagamento    Terça, 03/06/2025
Horário              19h51

ID da transação
E00416968202506032251xxxxxxxxxxx

Quem recebeu

Nome
CICLANO DE TAL
CPF/CNPJ
***.000.000-**
Instituição
Nu Pagamentos - IP

Quem pagou

Nome
FULANO DE TAL
CPF/CNPJ
***.000.000-**
Instituição
Banco Inter S.A.
```

### 2.8 C6 Bank（重建）

**识别关键词**：`C6`、`Banco C6 S.A.`、`336 - Banco C6 S.A.`、`Pix realizado!`、`Pix em andamento`、`Comprovante Pix`。
**E2E 标签**：`ID da transação`（与 `Código de autenticação` 并列）。
**已知字段顺序**（来自公开样本摘要）：状态行（`Pix em andamento` + 时间；`Pix realizado!` + 时间）→ recebedor（nome、banco、agência、conta，部分掩码）→ `Valor` → `Chave Pix`、`CPF/CNPJ` → `Data e hora`（por extenso）→ conta de origem（pagador、`336 - Banco C6 S.A.`、agência/conta）→ `ID da transação` → `Código de autenticação`。

来源等级：**reconstructed**。证据：
- 字段与顺序来自搜索工具对公开样本页的摘要（不是对 C6 官方文档的逐字核对）：摘要列出 “Pix em andamento/Pix realizado!”、“Código de autenticação”、“ID da transação”、“Data e hora por extenso”、“336 - Banco C6 S.A.”，来源页 <https://www.c6bank.com.br/blog/tudo-sobre-pix> 与 <third-party upload (URL withheld)>。
- 真实样本页（内容为 BB→C6 的收据，可证明 C6 的 ISPB 与机构名）：<third-party upload (URL withheld)>。
- 仿制页面使用相同标签 `Comprovante Pix`、`ID da Transação`、`Autenticação`，仅作旁证：<https://github.com/evandrolgp-web/c6bank/blob/main/index.html>。

```text
[logo C6]

Comprovante Pix

Pix realizado!
Quinta-feira, 06 de fevereiro de 2025, 15:51

Valor
R$ 1.500,00

Para
CICLANO DE TAL
CPF/CNPJ
***.123.456-**
Chave Pix
ciclano@exemplo.com
Banco
336 - Banco C6 S.A.
Agência
0001
Conta
1234567-8

De
FULANO DE TAL
CPF/CNPJ
***.654.321-**
Conta de origem
336 - Banco C6 S.A.
Agência
0001
Conta
7654321-0

Data e hora da transação
Quinta-feira, 06 de fevereiro de 2025, 15:51

ID da transação
E31872495202602061551A1B2C3D4E5F

Código de autenticação
6f1c2b9e-8a4d-4c1e-9f7a-0b2d3e4f5a6b

Você deverá informar o ID da transação que aparece nesse comprovante.
```

风险：真实 C6 收据可能把 `ID da transação` 放在 `Código de autenticação` 之前或之后；上述顺序需用一份真实 C6 PDF 校准（见 §3）。

### 2.9 Mercado Pago

**识别关键词**：`mercado pago`、`Mercado Pago`、`Comprovante de transferência`、`Comprovante de pagamento`、`Total`、`ID da transação Pix`、`Código de autenticação`、`PSP`、`323 - Mercado Pago`。
**E2E 标签**：`ID da transação Pix`。
**陷阱**：`Número da transação`（纯数字，信用卡收据）、`Código de autenticação`、`PSP`。
**日期**：Pix 版 `Quarta-feira, 15 de Maio de 2024 as 12:00:20`；pagamento 版 `Segunda-feira, 19 de agosto 2024, 09:59:19`。
**金额**：Pix 版直接 `R$ 0,01`；pagamento 版 `Total` 行 `R$ 1.100,00`。
**双方块**：`De`（Nome、`CPF: ***.000.000-**`）与 `Para`（Nome、CPF/CNPJ、PSP/instituição）。
**掩码**：`***.000.000-**`。

来源等级：**reconstructed**（结构来自真实截图 OCR + Scribd 图片 alt 文本 + 信用卡版真实 OCR）。证据：
- Scribd 733112037 的图片 alt 文本逐字：`Comprovante de transferência` / `Quarta-feira, 15 de Maio de 2024 as 12:00:20` / `R$ 0,01` / `De` / `FULANO DE TAL` / `CPF: ***.000.000-**` / `Mercad…`（<third-party upload (URL withheld)>，经 `r.jina.ai` 读取）。
- 同一文档的低分辨率截图 OCR 可见 `Mercado Pago`、收款人、`Banco C6 S.A.`、`Conta corrente`、`E10573521…`。
- 信用卡版完整字段（`Total`、`De`、`Para`、`Número da transação`）：GERPED `comp 1100.pdf`，<https://github.com/ericoneto1405/GERPED-PLUS/blob/main/data/comprovantes_dataset.jsonl>。

```text
mercado pago

Comprovante de transferência

Quarta-feira, 15 de Maio de 2024 as 12:00:20

R$ 0,01

De
FULANO DE TAL
CPF: ***.000.000-**

Para
CICLANO DE TAL
CPF/CNPJ: ***.654.321-**
Banco C6 S.A.
Agência: 0001
Conta: 1234567-8

ID da transação Pix
E10573521202405151800a1b2c3d4e5f

Código de autenticação
00D0D0FA0BEE00F00000000
```

（Pix 版的 `Total` 标签只在“pagamento”版式出现；Pix 转账版是裸金额。真实样本页底部的 `PSP: 323 - Mercado Pago` 也需按实际 PDF 校准。）

### 2.10 PicPay

**识别关键词**：`PicPay Instituição de Pagamento S.A`、`CNPJ nº 22.896.431/0001-10`、`Comprovante de Pix`、`ID da transação`、`Chave Pix do recebedor`、`Dados bancários do recebedor`。
**E2E 标签**：`ID da transação`。
**关键**：E2E 在 PDF 文本层**被拆成两行**（见 §1.2），必须先拼接。
**日期**：`14/nov/2024`（小写月缩写，dd/mmm/yyyy）。
**时间**：`- 19 55 32`（冒号被空格替代；2025 版 `- 10 44 01`）。
**金额**：`Valor` 行，`R$ 150,00`。
**双方块**：`Para`（Nome、CNPJ/CPF、Instituição）与 `De`（Nome、CPF、`PICPAY`）；顺序先 Para 后 De。
**附加块**：`Chave Pix do recebedor`、`Dados bancários do recebedor`（`AG 0000 | CC 0000000`）。
**掩码**：`***.000.000-**`。

来源等级：**copied**。来源：<third-party upload (URL withheld)> 和 <third-party upload (URL withheld)>。

```text
Comprovante de Pix
14/nov/2024 - 19 55 32

Valor

R$ 150,00
Para
CICLANO DE TAL
00.000.000/0000-00
BCO DO BRASIL S.A.

De
FULANO DE TAL
***.000.000-**
PICPAY

ID da transação
E22896431202411142255xxxxxxx
xxxx

Chave Pix do recebedor
00000000000000

Dados bancários do recebedor
AG 0000 | CC 0000000

                                      Ouvidoria:
                                      0800 025 2000 (dias úteis das 9h às 18h)
PicPay Instituição de Pagamento S.A
                                      SAC: 0800 025 8000
CNPJ nº 22.896.431/0001-10.           Canais de atendimento em libras:
                                      picpay.emlibras.com
```

（上面 `E22896431202411142255xxxxxxx` + `xxxx` 是原始断行；拼接后为 32 字符。）

### 2.11 PagBank

**识别关键词**：`PagBank`、`PagSeguro Internet Instituição de Pagamento S.A.`、`Comprovante de envio de Pix`、`Código da transação Pagbank`、`Código da transação Pix`。
**E2E 标签**：`Código da transação Pix`。
**陷阱**：`Código da transação Pagbank` 是 **UUID**（`0000000b-0000-00bb-a000-fa00e000acbc`），不是 E2E。
**日期**：`03/06/2025 às 18:00:24`。
**金额**：`Valor da transferência` 行。
**双方块**：`De`（Nome、CPF、Instituição）与 `Para`（Nome、CPF、Instituição、Chave）；先 De 后 Para。
**掩码**：`*** 000.000-**`（星号与数字间可能空格）。

来源等级：**ocr**。来源：数据集 `comprovante_021.jpg`，<https://github.com/Davidamascen07/Projeto-extractor-ocr/blob/main/extrator-comprovantes-ocr/data/processed/comprovantes_estruturados.json>。

```text
Comprovante de envio de Pix
03/06/2025 às 18:00:24

Valor da transferência
R$ 27,00

Tipo de transferência
Pix

Código da transação Pagbank
0000000b-0000-00bb-a000-fa00e000acbc

Código da transação Pix
E08561701202506032100xxxxxxxxxxx

De
FULANO DE TAL
CPF
***.000.000-**
Instituição
PagBank (PagSeguro Internet Instituição de Pagamento S.A.)

Para
CICLANO DE TAL
CPF
***.000.000-**
Instituição
NU PAGAMENTOS S.A. - INSTITUIÇÃO DE PAGAMENTO
Chave
(00) 00000-0000

Para dúvidas, ligue 4003-1775 ...
```

### 2.12 Sicoob（两种版式）

**识别关键词**：`SICOOB`、`SISTEMA DE COOPERATIVAS DE CRÉDITO DO BRASIL`、`PLATAFORMA DE SERVIÇOS FINANCEIROS DO SICOOB - SISBR`、`Pix - Comprovante de pagamento`、`COMPROVANTE DE EFETIVAÇÃO DE PAGAMENTO PIX`。
**E2E 标签**：`ID/Transação`（SISBR）/ `ID Transação`（旧版）。
**日期**：头部 `dd/mm/yyyy` + `HH:MM:SS`；正文 `Data/hora: dd/mm/yyyy HH:MM:SS`。
**金额**：`Valor:` 行右对齐。
**双方块**：`Pagador` 与 `Destinatário`，块内顺序 **Instituição → Nome → CPF/CNPJ**（注意：不是 Nome 在前）。
**掩码**：`**.**0.000/0000-**`。

#### 2.12.1 SISBR（PDF 文本层）

来源等级：**copied**。来源：<third-party upload (URL withheld)>（`dosp.pdf`，iText 2.1.7，2024-11-01）。

```text
                                SICOOB
              SISTEMA DE COOPERATIVAS DE CRÉDITO DO BRASIL
           PLATAFORMA DE SERVIÇOS FINANCEIROS DO SICOOB - SISBR


01/11/2024             Pix - Comprovante de pagamento                    17:57:56

                                ID/Transação
                     E04079285202411012037xxxxxxxxxxx

Valor:                                                                 R$ 1.592,99
Data/hora:                                                     01/11/2024 17:41:55
                                        PG a Prefeitura de Itajuba ref a devolucao
Descrição:
                                                              prestacao natal 2023

Pagador
                                        CCLA DE ITAJUBÁ - SICOOB SUDESTE
Instituição:
                                                                         MAIS
                                       CAMARA DE DIRIGENTES LOJISTAS DE
Nome:
                                                                     ITAJUBA
CPF/CNPJ:                                                   **.**0.000/0000-**

Destinatário
Instituição:                                              BCO DO BRASIL S.A.
Nome:                                                   MUNICIPIO DE ITAJUBA
CPF/CNPJ:                                                    **.**0.000/0000-**
```

#### 2.12.2 旧版 “COMPROVANTE DE EFETIVAÇÃO”（重建）

来源等级：**reconstructed**。证据：解析器代码中的真实标签与正则：<https://github.com/ArielAleksandrus/bank_audit/blob/main/src/app/shared/parsers/sicoob-parser.ts>（`COMPROVANTE DE EFETIVAÇÃO DE PAGAMENTO PIX`、`Destinatário`、`Nome`、`Data do pagamento`、`Valor R$`）；日期标签变体旁证：<https://github.com/VinyCarnauba06/Renomeador/blob/main/config.js>（注释明确“a variante Sicoob ... usa o rótulo ‘Data do pagamento’ em vez de ‘Realizado em’”）。

```text
COMPROVANTE DE EFETIVAÇÃO DE PAGAMENTO PIX

Destinatário
Nome CICLANO DE TAL
CPF/CNPJ **.**0.000/0000-**
Instituição BCO DO BRASIL S.A.

Pagador
Nome FULANO DE TAL
CPF/CNPJ **.**0.000/0000-**

Valor R$ 1.592,99
Data do pagamento 01/11/2024

ID Transação
E04079285202411012037xxxxxxxxxxx
```

### 2.13 Sicredi

**识别关键词**：`Sicredi`、`Comprovante de Pagamento Pix`、`Cooperativa e conta origem`、`Nome do destinatário`、`Autenticação Eletrônica`、`Número de Controle`。
**E2E 标签**：`ID da transação:`。
**陷阱**：`Autenticação Eletrônica:` 是**同一个 E2E** 的带点分组形式（`E264.0816.1202.5100.2210.3xxx.xxxx.xxxx`），**不是**独立哈希；`Número de Controle:` 是 11 位数字。
**日期**：`Realizado em: 02/10/2025 - 18:04:03`；`Emitido em:` 另有一行。
**金额**：`Valor: R$ 8.600,00`（标签与值同一行）。
**双方块**：扁平字段，不是块：`Solicitante`、`Cooperativa e conta origem`、`Nome do destinatário`、`CNPJ do destinatário`、`Instituição do destinatário`、`Agência e conta do destinatário`、`Nome do pagador`、`CNPJ do pagador`、`Instituição do pagador`。
**掩码**：本样本收据列出完整 CNPJ（企业）；个人样本通常 `***`。

来源等级：**ocr**（PDF 转文本/OCR）。来源：GERPED `sicredi_1759439052.pdf`，<https://github.com/ericoneto1405/GERPED-PLUS/blob/main/data/comprovantes_dataset.jsonl>。

```text
Comprovante de Pagamento Pix
Sicredi
Valor: R$ 8.600,00
Realizado em: 02/10/2025 - 18:04:03
Solicitante: FULANO DE TAL
Cooperativa e conta origem: 0000/00000-0
Nome do destinatário: CICLANO DE TAL
CNPJ do destinatário: 00.000.000/0000-00
Instituição do destinatário: STONE IP S.A.
Agência e conta do destinatário: 0/00000000-0
Nome do pagador: FULANO COMERCIO E ATACADO LTDA
CNPJ do pagador: 00.000.000/0000-00
Instituição do pagador: BANCO COOPERATIVO SICREDI S.A.
ID da transação: E26408161202510022103xxxxxxxxxxx
Autenticação Eletrônica: E264.0816.1202.5100.2210.3xxx.xxxx.xxxx
Número de Controle: 00000000000
Emitido em: 02/10/2025 - 18:04:12
* A transação acima foi realizada no nosso Aplicativo Sicredi conforme as condições especificadas neste comprovante.
* Os dados digitados são de responsabilidade do usuário.
Serviços por telefone 3003 4770 (Capitais e Regiões Metropolitanas) / 0800 724 4770 (Demais Regiões)
SAC 0800 724 7220 / Ouvidoria 0800 646 25 19
```

### 2.14 BTG Pactual

**识别关键词**：`BTG Pactual`（OCR 常成 `Gªpactual`）、`Comprovante de transferência`、`ID da transação`、`Código de autenticação`、`Transação via Pix`。
**E2E 标签**：`ID da transação`（标签单独一行，值下一行）。
**陷阱**：`Código de autenticação`（hex）。
**日期**：`04 Jun. 2025, 20:17:55`（dd Mmm. yyyy, HH:MM:SS）。
**金额**：`Valor` 行。
**双方块**：`Para`（Nome、`CPF:***000.000-**` 紧贴标签、Instituição）与 `De`（Nome、`CPF: ***000.000-**`、`Banco BTG Pactual S.A.`）；先 Para 后 De。
**掩码**：`***000.000-**`（OCR 缺点）。

来源等级：**ocr**（两份样本一致）。来源：数据集 `comprovante_010.jpg` / `comprovante_073.jpg`，<https://github.com/Davidamascen07/Projeto-extractor-ocr/blob/main/extrator-comprovantes-ocr/data/processed/comprovantes_estruturados.json>。

```text
Gªpactual

Comprovante de transferência
04 Jun. 2025, 20:17:55

Valor
R$ 38,00
Para
CICLANO DE TAL
AS CPF:***000.000-**
Nu Pagamentos S.A. - Instituição de Pagamento
De
FULANO DE TAL
LS CPF: ***000.000-**
Banco BTG Pactual S.A.
ID da transação

E30306294202506042317xxxxxxxxxxx

Código de autenticação
fedelea000d000eab0f00a0d0000blea

& Transação via Pix
```

（`AS CPF:` / `LS CPF:` 的 `AS`/`LS` 是 OCR 噪声，实际可能为头像占位或 `CPF:`。E2E 的 `E30306294…` 在 OCR 中显示为 `ES30306294…`。）

---

## 3. 无法从一手来源确认的点

1. **Nubank 分享出的 PDF 是否有文本层**：只拿到 App 的 GraphQL 屏幕数据与截图，没有官方 PDF 文件。
2. **Nubank 转出收据的块顺序**：数据集显示 `Destino` 在 `Origem` 前，pynubank mock 显示 `Origem` 在 `Destino` 前；可能是“转入/转出”两种 screenType，但没有官方文档确认。
3. **Inter 的 PDF 载体**：官方帮助只说“PDF 2ª via”，公开样本都是截图；无法确认导出 PDF 是否带文本层。
4. **C6 的真实收据 PDF**：未取得由 C6 作为付款方/出账方生成的 PDF 或清晰截图；§2.8 的字段顺序是重建。公开的“C6 Bank”Scribd 文档内容实际是 **BB SISBB** 收据（收款方为 C6）。
5. **Mercado Pago Pix 版的完整逐字布局**：只有 Scribd 图片 alt 文本（前 6 行）+ 低分辨率 OCR；`PSP`、`Total`、`Código de autenticação` 的位置未逐字确认。
6. **各家“邮件里的收据”内容**：未取得任何银行发送的完整收据邮件正文。仅 BB SISBB 收据有 `Notificacao enviada em:` 行；BCB 只规定通知至少含 recebedor 名与金额（条款 13）。
7. **PagBank 是否把 `Código da transação Pagbank` 换成别的名字**：只有一个 OCR 样本。
8. **Caixa Internet Banking 版**：样本 PDF 是扫描件（HP Laser MFP），文本片段来自搜索引擎抽取，未能本地 `pdftotext` 复核。
9. **Sicoob 旧版**（`COMPROVANTE DE EFETIVAÇÃO…`）的完整行序：只有解析器正则与日期标签旁证，没有 PDF。
10. **BTG 的 `AS CPF` / `LS CPF` 前缀含义**：OCR 噪声，无法确认原文。
11. **E2E 是否可能带空格打印**：BTG OCR 出现 `ES30306294…`（多一个 S）；未确认是 OCR 还是排版。

---

## 4. Implications for pixhist

### 4.1 解析器（`POST /v1/ingest/receipt`）

1. **先拼接再匹配 E2E**：把整个文本按行读入，遇到 `ID da transação`/`ID/Transação`/`Código da transação Pix`/`Número de Controle`/`Identificação`/`ID` 后，把**后续 1–2 行**的空格去掉拼接，再用 `^[ED][0-9]{8}[0-9]{12}[A-Za-z0-9]{11}$` 校验。PicPay 的拆行是硬需求。
2. **OCR/打印纠错只作用于前 20 位**：`E` 后 8+12 位必须是数字；把 `O→0、D→0、Q→0、I→1、l→1、S→5、B→8` 做条件替换后再校验，否则 BB/Inter/BTG 的收据会被判 `invalid_e2e_id`。
3. **标签优先级**（避免取错）：
   - 最高：`ID da transação`、`ID/Transação`、`ID Transação`、`ID transação`、`ID da Transação`、`Código da transação Pix`、`Número de Controle`/`Número de controle`（Bradesco Celular e App 均为 E2E；**但** `N° de controle` 的 Confirmação de Operação 是 21 位数字，不是）、`Identificação`（仅 Bradesco Confirmação）。
   - 次选：孤立的 32 字符 `E…` 行（BB App 的标签可能丢失）。
   - **绝不取**：`Identificador`（Nubank TxId / Bradesco TxId / Caixa TxId）、`Número de Controle`（Sicredi 11 位 / Bradesco Confirmação 21 位）、`Código da operação`（Caixa 11 位）、`Chave de segurança`、`Autenticação`/`Autenticação Eletrônica`（Sicredi 是同一 E2E 但带点，仍应优先取 `ID da transação`）、`Código de autenticação`、`Código da transação Pagbank`（UUID）。
4. **E2E 前缀不能用于银行识别或账户校验**：它是付款方 PSP 的 ISPB。Nubank 收据可能出现 `E60746948…`；C6 收款收据可能出现 `E00000000…`。账户 `ispb` 必须来自 `POST /v1/accounts`，不能从收据反推。
5. **方向判定**：不要依赖标题（`Pix enviado`/`Pix recebido`/`Comprovante de transferência` 在转出和转入都可能出现）。比较 owner 的 `document`/`name` 与 `Pagador`/`Origem`/`De` vs `Recebedor`/`Destino`/`Para`：
   - owner 只出现在 pagador 侧 → `out`；
   - owner 只出现在 recebedor 侧 → `in`；
   - 两侧都像 owner（own-account transfer）→ 按 CONTRACT 生成两条 entry 或要求 `?direction=`；
   - 都判不出 → `422 unparseable_receipt`（不要猜）。
6. **holder_mismatch**：CONTRACT 要求对 owner-side 方做同 owner 判定。注意 Nubank 的 bullet 掩码 `•••` 与 Sicoob 的 `**.**0.000/0000-**`；只比较**可见字符**，不要补零。
7. **金额**：接受 `R$ 1.234,56`、`R$1.234,56`、`R$ 1234,00`、`26,01`、`R$ 0,01`。当 `Valor Original` 与 `Valor Atualizado` 同时出现时取 `Valor Original`（Caixa Gerenciador 的 `Valor Atualizado` 是罚款/利息场景，不是 Pix 原始金额）。
8. **日期**：按 §1.3 的格式表实现；Inter 的 `19h51` 与 PicPay 的 `19 55 32` 是必须支持的非标准时间。日期缺年份时（少见）应拒绝而不是猜。
9. **PDF 文本层**：`pdftotext` 类提取对 Itaú/Bradesco/BB/Caixa/Santander/Sicoob/Sicredi/PicPay 有效；对 Caixa App（pdfmake 图片）、Inter/C6/PagBank/BTG/Nubank 截图无效。CONTRACT 已声明“scanned images are not OCR'd”，因此这些银行只能靠客户端先把截图 OCR 成文字再以 `text/plain` 推送；README 与 `/v1/agent` 应写明。
10. **同一 E2E 的重复**：收据可能同时被付款方和收款方导入（两个 account），CONTRACT 的 `(e2e_id, account_id)` 主键已覆盖；解析器不要因为“已存在同一 E2E”而丢弃另一账户的 entry。
11. **`raw` 保存**：把提取到的纯文本（而非 PDF 二进制）放进 `raw`，并记录 `source:"receipt"`；PDF 原文不入库（5 MB 限制、隐私）。

### 4.2 文档与测试

- 在 `docs/` 增加一张“收据标签 → 字段”的映射表（可直接引用本报告的 §1.1），作为 parser 的契约测试来源。
- 为每个银行准备**去标识化**的 fixture：保留标签与格式，替换姓名/文档/金额/E2E 随机段；至少覆盖：Nubank（bullet 掩码）、Itaú（4 版式）、Bradesco（4 版式）、BB（2 版式）、Caixa（3 版式）、Santander、Inter（`19h51`）、PicPay（拆行）、PagBank（UUID 陷阱）、Sicoob（`ID/Transação`）、Sicredi（`Autenticação Eletrônica`）、BTG、C6/MP（重建样本，标注）。
- 解析器的错误码：找不到 E2E/金额/日期 → `422 unparseable_receipt`；E2E 校验失败 → `rejected: invalid_e2e_id`；金额 ≤ 0 → `invalid_amount`；日期无法解析 → `invalid_timestamp`；owner 文档可见字符冲突 → `holder_mismatch`。

### 4.3 不应做的事

- 不要用 E2E 前缀反推 `ispb` 或银行名（会错，见 §1.2）。
- 不要把 `Identificador`、`Código da operação`、`Chave de segurança`、`Autenticação`、`Código de autenticação` 当作 E2E；`Número de Controle` 只在 Bradesco Celular/App 版式里是 E2E（Sicredi 的 11 位、Bradesco Confirmação 的 21 位都不是）。
- 不要规范化或补全对方文档（CONTRACT 要求原样存储）。
- 不要对扫描图片做 OCR 后当作“已验证”；OCR 噪声会导致 E2E 错位，必须走纠错 + 校验，失败就拒绝。
- 不要假设收据标题能决定方向。
