# Banrisul — 银行兼容性侦察（DREX）

调研日期：2026-12-08。范围：Banrisul 集团在巴西的 Pix 收款、发送、流水、回单、Open Finance 与接入成本。仓库只读；本文件与 `banrisul.json` 是唯一产出。

证据等级：**官方文档/官方门户** > **官方手册（含 Banrisul 开发团队公开转发的 PDF）** > **公开真实回单** > **聚合商文档** > **第三方论坛**。凡未能从一手来源确认的，正文写 `unknown`，并在最后一节列出。

`docs/research/receipt-layouts.md` 的 14 家银行样本中没有 Banrisul；`bank-apis-digital.md`、`bank-apis-incumbents.md` 也没有 Banrisul 章节。本文是新增证据，不是对既有段落的复述。

---

## 1. 身份：账户持有人到底在和谁打交道

### 1.1 两个法人，不要混用

| 角色 | 官方名称（BCB 名单） | ISPB | CNPJ | 类型 | Pix 参与方式 |
|---|---|---|---|---|---|
| **账户持有人实际开户的银行** | `BCO DO ESTADO DO RS S.A.`（长名 `Banco do Estado do Rio Grande do Sul S.A.`） | **92702067** | 92.702.067/0001-96 | Banco Múltiplo | SPI 直接；Pix 义务型；Provedor de Conta Transacional；允许发起支付；FSS 是 |
| **支付机构（品牌同名实体）** | `BANRISUL PAGAMENTOS IP` | **92934215** | 92.934.215/0001-06 | Instituição de Pagamento | SPI 间接；Pix 可选型；Provedor de Conta Transacional；不允许发起支付；FSS 否 |

来源：BCB《Lista de participantes ativos do Pix》2026-12-07 的 CSV 两行（序号 64 是 92702067，序号 41 是 92934215），以及同内容 PDF 第 210 行（92702067）、第 140 行（92934215）：
- CSV：<https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix/lista-participantes-instituicoes-em-adesao-pix-20261207.csv>
- PDF：<https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix_pdf/lista-participantes-instituicoes-em-adesao-pix-20261207.pdf>
- 长名与 STR 记录（`92702067,BCO DO ESTADO DO RS S.A.,041,Sim,RSFN,Banco do Estado do Rio Grande do Sul S.A.,22/04/2002`）：<https://www.bcb.gov.br/content/estabilidadefinanceira/str1/ParticipantesSTR.csv>

Banrisul 官网页脚自报的法人也是银行：`Banrisul S.A. CNPJ 92.702067/0001-96`（<https://www.banrisul.com.br/bob/site/link/pix-cobranca.html>）。`BANRISUL PAGAMENTOS IP` 是品牌同名的支付机构（按名称判断；BCB 名单只给法人类型，不说明集团关系），不是零售账户的开户行。

**仓库数据问题（只读发现，不在本 lane 修改）**：`server/data/participants.json` 把 `short_name: "Banrisul"` 挂在 `92934215`（IP）上，而 `92702067`（银行）的 `short_name` 是 `null`（`jq` 可复现；`92702067` 在文件第 4128 行附近）。如果 DREX 的银行选择器按 `short_name` 展示，客户会选到支付机构而不是开户银行。建议后续把品牌映射移到 `92702067`，并保留 `92934215` 为 `Banrisul Pagamentos`。

### 1.2 服务的客户类型

- 个人（PF）：有 `Para você` /  conta corrente / App Banrisul / Conta Digital 等入口（<https://www.banrisul.com.br/bob/site/link/app-banrisul.html>）。
- 企业（PJ）：有 `Empresas` / Office Banking / Conta Empresarial / Conta MEI 等入口（<https://www.banrisul.com.br/bob/site/link/pix-empresa.html>）。
- MEI / EI：`Pix Empresa` 页面明确写 “você que é PF, MEI ou EI, ainda tem isenção da tarifa Pix”（<https://lp.banrisul.com.br/bdg/link/pix-empresa.html>）。
- 政府/公共实体：Pix Cobrança 页面写 “empresas e entes públicos”，公共实体的 adesão 需通过支行（<https://www.banrisul.com.br/bob/site/link/pix-cobranca.html>）。

因此 JSON 的 `segments` 是 `personal: true, company: true`。

### 1.3 一个必须写进解析器的细节

回单/回调里的 `endToEndId` 前缀是**付款方 PSP 的 ISPB**，不是收款方开户行。公开样本中 Banrisul 银行付款的 E2E 是 `E92702067…`；`E92934215…` 作为 E2E 前缀没有被公开样本观察到（见 Unverified）。收款到 Banrisul 账户的 E2E 可能来自任何银行。不能拿 E2E 前缀反推“这笔是 Banrisul 的账户”。

公开真实回单中的例子：`E92702067202404091708xxxxxxxxxxx`（付款方为 Banrisul 企业账户）——third-party upload (URL withheld)。

---

## 2. Banco Central API Pix（收款侧）

### 2.1 是否提供、给谁

**提供**。Banrisul 的 API Pix 是 BCB API Pix 规范的 PSP 实现，产品页面向 “empresas e desenvolvedores”，用于生成 QR Code、实时处理收款和自动对账（<https://developers.banrisul.com.br/BPI/link/api-pix.html>）。2026-06-15 的行业媒体 Coletiva 报道（引述 Banrisul 发布）也把它定位为 “serviços Pix voltados às pessoas jurídicas” 的专用 API（<https://coletiva.net/panorama/banrisul-amplia-integracao-do-pix-para-empresas-com-api-dedicada/>）。

**谁可以用**：Banrisul 的 **PJ/CNPJ 客户**（含 MEI，因为 MEI 有 CNPJ）。Pix Cobrança 产品本身对 PF、PJ、MEI 开放，但 API Pix 的接入段落写得很清楚：先做 Pix Cobrança 的 **CNPJ** 注册，再由支行把客户注册到 API Pix；已有 Pix Cobrança 注册的客户可以发邮件到 `api@banrisul.com.br`，提供 CNPJ、razão social、联系人姓名和邮箱（<https://www.banrisul.com.br/bob/site/link/midias/55084_Manual-Pix-Cobranca-para-Recebedores.pdf>，第 12–13 页）。

**矛盾点**：Banrisul 的集成手册 v1.5 说客户端证书的 CN 可以放 **CNPJ 或 CPF**（见 2.2），这暗示 PF 也可能拿到证书；但同一份 Pix Cobrança 手册的 API 接入流程只接受 CNPJ。本文按“产品只卖给公司/CNPJ”记 `api_pix.who = "company"`，并把 PF 能否接入列入 Unverified。MEI 不是独立枚举，归入 company。

### 2.2 凭证、证书与 OAuth2

官方集成手册（Banrisul `Especificação API-PIX MTLS para clientes Banrisul`，v1.5，2023-12-26；公开副本由 ACBr 论坛成员转发，其称从 Banrisul 开发联系人处收到）：
- 手册 PDF：<https://drive.google.com/file/d/1BqBoJ_nhv63Ma7QXFZSG_6UD9xtQ_ECQ/view>
- 转发帖：<https://www.projetoacbr.com.br/forum/topic/77186-pix-banrisul-alguma-previs%C3%A3o/>

关键事实：

1. **双向 TLS 是硬要求**。访问 API 端点必须用 HTTPS + mTLS。
2. **客户端证书由 Banrisul 签发**：客户生成 **RSA ≥ 2048 位**密钥和 CSR，CSR 的 `CN` 必须是 **CNPJ（或 CPF）**；把 CSR 交给 Banrisul，Banrisul 生成并返回客户端证书；实际部署通常把证书导入带密码的 `.pfx`。手册 Anexo A 给出的示例文件名是 `MTLS-H-92934215000106-20230406.cer`，即 CN 用了 **Banrisul Pagamentos IP 的 CNPJ**（92934215）。这说明 API Pix 的证书/合同实体可能是 IP 而不是银行；但手册正文又称 “clientes Banrisul”，本文不把这一点写成确定结论（见 Unverified）。
3. **生产与 homologação 主机**：
   - 生产：`https://mtls-api.banrisul.com.br`
   -  Homologação：`https://mtls-api-h.banrisul.com.br`
4. **Token 端点**：`POST /auth/oauth/v2/token`（不在 `/pix/api-mtls` 前缀下）。`Authorization: Basic base64(client_id:client_secret)`；body 为 `grant_type=client_credentials&scope=...`；示例响应 `expires_in: 3600`。
5. **OpenAPI 里的 tokenUrl 是占位符**：`https://pix.example.com/oauth/token`，不要照抄；以手册的 `/auth/oauth/v2/token` 为准（<https://developers.banrisul.com.br/pages/docs/clientes-banrisul/api-pix-v2.10.0.html> 的 `components.securitySchemes.OAuth2.flows.clientCredentials.tokenUrl`）。

### 2.3 OAuth2 scopes（逐字）

来自 API 文档 2.10.0 与手册 v1.5：

`cob.write`, `cob.read`, `cobv.write`, `cobv.read`, `lotecobv.write`, `lotecobv.read`, `pix.write`, `pix.read`, `webhook.read`, `webhook.write`, `payloadlocation.write`, `payloadlocation.read`, 以及 2.10.0 新增的 `cobr.write`, `cobr.read`, `rec.write`, `rec.read`, `solicrec.write`, `solicrec.read`, `webhookrec.read`, `webhookrec.write`, `webhookcobr.read`, `webhookcobr.write`, `payloadlocationrec.write`, `payloadlocationrec.read`。

来源：<https://developers.banrisul.com.br/pages/docs/clientes-banrisul/api-pix-v2.10.0.html>；手册 v1.5 第 5–6 页（只列到 `webhook.write`，因为 v1.5 早于 2.10 的 recorrência 端点）。

DREX 收款只需要 `pix.read`、`webhook.read`、`webhook.write`；如果要读回调/轮询，不需要 `pix.write`（`pix.write` 只用于 devolução）。

### 2.4 端点与路径前缀

API 文档 2.10.0 的 servers：
- `https://mtls-api.banrisul.com.br/pix/api-mtls`（生产）
- `https://mtls-api-h.banrisul.com.br/pix/api-mtls`（homologação）

路径（节选，全部是 BCB 标准路径）：
- `POST /cob`、`PUT /cob/{txid}`、`PATCH /cob/{txid}`、`GET /cob/{txid}`、`GET /cob`
- `PUT /cobv/{txid}`、`PATCH /cobv/{txid}`、`GET /cobv/{txid}`、`GET /cobv`
- `PUT /lotecobv/{id}`、`PATCH /lotecobv/{id}`、`GET /lotecobv/{id}`、`GET /lotecobv`
- `POST /loc`、`GET /loc`、`GET /loc/{id}`、`DELETE /loc/{id}/txid`
- `GET /pix/{e2eid}`、`GET /pix`、`PUT /pix/{e2eid}/devolucao/{id}`、`GET /pix/{e2eid}/devolucao/{id}`
- `PUT /webhook/{chave}`、`GET /webhook/{chave}`、`DELETE /webhook/{chave}`、`GET /webhook`
- 2.10 新增：`POST /rec`、`GET /rec`、`GET /rec/{idRec}`、`PATCH /rec/{idRec}`、`POST /solicrec`、`GET /solicrec/{idSolicRec}`、`PATCH /solicrec/{idSolicRec}`、`POST /cobr`、`PUT /cobr/{txid}`、`GET /cobr`、`GET /cobr/{txid}`、`PATCH /cobr/{txid}`、`POST /cobr/{txid}/retentativa/{data}`、`PUT /webhookrec`、`GET /webhookrec`、`DELETE /webhookrec`、`PUT /webhookcobr`、`GET /webhookcobr`、`DELETE /webhookcobr`

**没有** `/transferencia`、`/pagamento`、`/send` 之类的发送路径。这条很重要：API Pix 只解决收款/退回收款，不解决“账户持有人发出去的 Pix”。

### 2.5 Webhook：注册、鉴权、重试、路径

**注册**：按 Pix key（`{chave}`，DICT 的 chave）注册：

```http
PUT /pix/api-mtls/webhook/{chave}
Authorization: Bearer <token>
Content-Type: application/json

{"webhookUrl": "https://pix.example.com/api/webhook/"}
```

响应 `200 OK`。查询：`GET /webhook/{chave}`；删除：`DELETE /webhook/{chave}`；列表：`GET /webhook`（支持 `inicio`/`fim`/分页）。来源：API 文档 2.10.0 的 `paths./webhook/{chave}` 与手册 v1.5 第 34–37 页。

**覆盖范围**：文档原文 “Endpoint para configuração do serviço de notificações acerca de Pix recebidos. **Somente Pix associados a um txid serão notificados.**” 也就是说，直接按 key 收到、没有 `txid` 的 Pix 不会触发 webhook；必须用 `GET /pix` 轮询补全。这是 BCB 标准的限制，不是 Banrisul 的偏差（API 文档与 BCB 2.10.0 同文）。

**回调鉴权**：**双向 mTLS**，没有文档化的 IP allowlist、header token 或 HMAC。
- 客户端的回调 endpoint 必须要求 mTLS，并校验 Banrisul 的证书。
- Banrisul 调用回调时出示的证书 CN：生产 `mtls-api.banrisul.com.br`，homologação `mtls-api-h.banrisul.com.br`；手册说这些是 “certificados de mercado, emitidos por Autoridades Certificadoras amplamente reconhecidas”。
- 反向，客户端 endpoint 也要向 Banrisul 出示证书，CN 放站点名，同样由公共 CA 签发。
- 手册 Anexo A 第 40 页：`(3) Certificado do site do cliente, com nome do site no Common Name do Requerente`；`(4) Certificado do site do Banrisul, com nome do site no Common Name do Requerente`。
- 没有给出具体 CA 名称、证书 pinning 或 IP 段。

来源：手册 v1.5 第 38–40 页（<https://drive.google.com/file/d/1BqBoJ_nhv63Ma7QXFZSG_6UD9xtQ_ECQ/view>）；BCB 2.10.0 的 callback 描述也写明 “Este serviço está protegido por uma camada de autenticação mTLS”（<https://raw.githubusercontent.com/bacen/pix-api/2.10.0/openapi.yaml>）。

**回调 URL 后缀**：Banrisul 的文档把 callback 定义为 `POST {webhookUrl}/pix`（BCB 标准的 `{$request.body#/webhookUrl}/pix`），即注册的 `webhookUrl` 后面自动加 `/pix`。没有自定义后缀或不同 envelope。

**重试行为**：`unknown`。Banrisul 手册没有写重试次数/退避；BCB 2.10.0 把 callback 的 SLA 明确留给每个 PSP（“O SLA específico a ser definido no contexto dos acionamento dos callbacks fica a cargo de cada PSP recebedor”）。DREX 不能假设会重试，必须自己做轮询兜底。

**文档不一致（接入时要按规范而不是按示例）**：
- 手册第 34 页的 webhook 配置示例写成 `POST https://mtls-api-h.banrisul.com.br/pix/api-mtls/webhook`（没有 `{chave}`，方法也不是 `PUT`）；同一页正文和 API 文档都写 `PUT /webhook/{chave}`。以 API 文档为准。
- 手册第 38 页的回调 JSON 示例在 `txid` 后少了一个逗号（排版错误），不是 schema 偏差。

### 2.6 回调 payload：与标准 body 的逐项对比

标准 body（BCB 2.10.0 / Banrisul 2.10.0）：

```json
{
  "pix": [
    {
      "endToEndId": "E12345678202009091221kkkkkkkkkkk",
      "txid": "c3e0e7a4e7f1469a9f782d3d4999343c",
      "valor": "110.00",
      "horario": "2020-09-09T20:15:00.358Z",
      "infoPagador": "0123456789",
      "devolucoes": [
        {
          "id": "123ABC",
          "rtrId": "D12345678202009091221abcdf098765",
          "valor": "10.00",
          "horario": {"solicitacao": "2020-09-09T20:15:00.358Z"},
          "status": "EM_PROCESSAMENTO"
        }
      ]
    }
  ]
}
```

确认点：
- 外层是 `{"pix":[...]}`，不是单个对象，也不是 `{"pix": {...}}`。
- `pix[]` 的必填字段是 `endToEndId`、`valor`、`horario`；`txid`、`chave`、`infoPagador`、`devolucoes` 可选；`componentesValor` 在带 vencimento/recorrência 的收款里可能出现（标准字段）。
- `valor` 是**字符串**，格式 `\d{1,10}\.\d{2}`（例如 `"110.00"`），不是整数分。
- `horario` 是 RFC 3339 date-time（带毫秒和 `Z`）。
- `devolucoes` 是数组；每个元素有 `id`、`rtrId`、`valor`、`horario.solicitacao`、`status`。
- 没有 Banrisul 自加的字段、改名字段或不同 envelope。

**偏差结论：`payload_deviations = []`**。Banrisul 的 2.10.0 文档在 `/pix` 参数和 `Pix` schema 上与 BCB 2.10.0 相同（可逐项对比：`GET /pix` 的 10 个参数完全一致；`components.schemas.Pix` 的字段/必填/pattern 一致；`components.examples.pixWebhook1/2` 也相同）。唯一的“怪”是 BCB 自己示例里的 `devolucoes` 写成了对象而不是数组（schema 仍是数组），这是 BCB 示例的遗留问题，不是 Banrisul 的改动：
- Banrisul：<https://developers.banrisul.com.br/pages/docs/clientes-banrisul/api-pix-v2.10.0.html>
- BCB：<https://raw.githubusercontent.com/bacen/pix-api/2.10.0/openapi.yaml>

### 2.7 收款列表：`GET /pix`

**有**。`GET /pix` 用于“Consultar Pix recebidos”；`GET /pix/{e2eid}` 用于单笔查询。响应：

```json
{
  "parametros": {
    "inicio": "...",
    "fim": "...",
    "paginacao": {
      "paginaAtual": 0,
      "itensPorPagina": 100,
      "quantidadeDePaginas": 1,
      "quantidadeTotalDeItens": 2
    }
  },
  "pix": [ { "endToEndId": "...", "txid": "...", "valor": "...", "horario": "...", "infoPagador": "...", "devolucoes": [] } ]
}
```

查询参数（Banrisul 2.10.0 与 BCB 2.10.0 完全一致）：`inicio`（必填）、`fim`（必填）、`txid`、`txIdPresente`、`devolucaoPresente`、`finalidadeMED`、`cpf`、`cnpj`、`paginaAtual`、`itensPorPagina`。`cpf`/`cnpj` 是付款方文档过滤，二者不能同时用。

- **最大窗口**：文档没有写。手册 v1.5 的示例查询是 `inicio=2023-09-01T00:00:00Z&fim=2023-09-30T23:59:59Z`，即 **30 天**的示例，但没有声明 30 天是上限。JSON 里不写成确定值，列入 Unverified。
- **分页**：示例 `itensPorPagina: 100`；API schema 只要求 ≥1，没有声明最大值。
- **保留期**：文档没有写。不要把“银行内部保留 5 年”当成 API 可查 5 年；列入 Unverified。

来源：API 文档 2.10.0 的 `paths./pix`；手册 v1.5 第 29–31 页。

### 2.8 沙箱

**有**：homologação 主机 `https://mtls-api-h.banrisul.com.br`（API 文档 servers；手册第 5 页）。ACBr 论坛的第三方集成者报告，Banrisul 通过邮件提供过测试凭据，并用 `mtls-api-h` 做 homologação（<https://www.projetoacbr.com.br/forum/topic/77186-pix-banrisul-alguma-previs%C3%A3o/>）。这不是自助 sandbox：仍要 Banrisul 发 client_id/secret 和客户端证书。

---

## 3. 账户持有人发出的 Pix

### 3.1 结论

**没有公开的、可按账户列出“已发送 Pix”并返回 `endToEndId` 的 API。**

证据：
1. API Pix 2.10.0 的完整路径表没有发送/转账端点（只有 cob/cobv/cobr/rec/lotecobv/loc/pix recebido/devolução/webhook）。见上节 2.4 与 <https://developers.banrisul.com.br/pages/docs/clientes-banrisul/api-pix-v2.10.0.html>。
2. 开发者门户的 API 目录只有：PIX、Cobrança de Títulos、CORBAN Digital、Consignado INSS、Consignado RS、Finanças em Dia（<https://developers.banrisul.com.br/BPI/link/catalogo-apis.html>）。其中 “API de Pagamentos”（parceiros）只处理 `titulos`、`arrecadacoes`、`status`、`debitos`（boleto/arrecadação），不是 Pix 发送：<https://developers.banrisul.com.br/pages/docs/parceiros-banrisul/pagamentos-v1.html>。
3. `Pix Transferência` 是 App/Office Banking 的产品功能，不是 API（<https://lp.banrisul.com.br/bdg/link/pix-empresa.html>）。
4. Open Finance 的 `payments-consents v5.0.0` 是给 **ITP（支付发起者）** 发起支付的，不是给账户持有人列历史已发 Pix；Banrisul 的 OF 目录里确实有该 API，但它不覆盖“客户自己在 App 里发的 Pix”（<https://data.directory.openbankingbrasil.org.br/participants>）。

### 3.2 能拿到 E2E 的替代路径

- **回单**：发出的 Pix 会生成 “Recibo de Pagamento” PDF，里面 `ID Transação:` 就是 E2E（见第 5 节）。这是目前唯一能拿到“客户自己发的 Pix”的 E2E 的稳定路径。
- **Open Finance 流水**：有交易，但**没有 E2E**，只能作为未确认条目（见第 4、6 节）。
- **API Pix 的 devolução**：只覆盖“收到的 Pix 的退款”，不是发送；响应里的 `rtrId` 是退款 id，不是新 Pix 的 E2E。

因此 JSON：`sent_pix.api = "no"`，`carries_e2e = "unknown"`（没有 API 可承载），`can_list_history = "unknown"`，`webhook = "unknown"`，`who = "unknown"`。这不是说 Banrisul 不给客户看已发 Pix（App/Office Banking 都给），而是说没有公开 API 可编程获取。

---

## 4. 流水（extrato）API

### 4.1 没有 Banrisul 自有的公开流水 API

开发者门户的完整 API 目录没有 “Extrato/Conta Corrente/Statement” 产品（<https://developers.banrisul.com.br/BPI/link/catalogo-apis.html>）。企业侧的 “Conciliação Bancária” 是 **FEBRABAN 200/240 文件**，不是 API，而且这些文件本身不带 E2E：页面只写 “extratos em formato eletrônico padronizado / layouts FEBRABAN 200 e 240 posições”（<https://www.banrisul.com.br/bob/site/link/conciliacao-bancaria.html>）。仓库的 `statement-files.md` 已说明 CNAB/OFX 不把 E2E 作为结构化字段；Banrisul 没有给出反例。

### 4.2 唯一的编程式流水：Open Finance Accounts API（不是 Banrisul 自有 API）

Banrisul 作为 Open Finance 数据持有方（data transmitter）有活跃的 Accounts API：

- 目录记录：`BCO DO ESTADO DO RS S.A.`，`RegistrationId: 92702067`，`Status: Active`，`AuthorisationServer` 的 `Issuer: https://openbanking.banrisul.com.br`，`ApiResources` 含 `accounts v2.5.1 [Active]`，端点 `https://mtls-openbanking.banrisul.com.br/open-banking/accounts/v2/accounts/{accountId}/transactions-current`；同服务器还有 `customers-personal v2.3.0`、`customers-business v2.3.0`、`consents v3.3.1`、`credit-cards-accounts v2.4.0`。
  - 来源：<https://data.directory.openbankingbrasil.org.br/participants>（用 `jq` 过滤 `OrganisationName == "BCO DO ESTADO DO RS S.A."`）。
- Discovery document 的 `scopes_supported` 含 `accounts`、`credit-cards-accounts`、`consents`、`customers`、`payments` 等；`authorization_endpoint` 是 `https://ww14.banrisul.com.br/app/openfinancetransmissor`（路径里直接有 `transmissor`）。
  - 来源：<https://openbanking.banrisul.com.br/.well-known/openid-configuration>

**字段**（Open Finance Brasil Accounts 2.5.1）：
- 交易类型：`type`，Pix 是 `"PIX"`；方向：`creditDebitType` ∈ `{CREDITO, DEBITO}`。
- 交易 id：`transactionId`（机构自定义，**不是** E2E）。
- 时间：`transactionDateTime`；金额：`transactionAmount`（对象，含 `amount`/`currency`）。
- 对手方：`partieCnpjCpf`（CPF/CNPJ，条件必填）、`partiePersonType`、`codeISPB`（机构 ISPB）、`partieCompeCode`/`partieBranchCode`/`partieNumber`/`partieCheckDigit`（可选）。
- **没有** `endToEndId`、`txid`、Pix key、对手方姓名。仓库 `docs/research/open-finance-accounts-api.md` 已对 1.0.0-rc6.5 到 2.5.1 做过穷举，结论一致。
- 来源：<https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml>；PRD：<https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1738965008>。

**历史深度**（标准，不一定是 Banrisul 的实际保留）：
- `/transactions`：最多查询过去 12 个月 + 未来 12 个月。
- `/transactions-current`：过去 7 天 + 未来 12 个月。
- 来源：仓库 `open-finance-accounts-api.md` §“History window and limits”，其引用为 Accounts 2.5.1 的 `fromBookingDate`/`toBookingDate` 描述；原始规范同上。

**谁可以用**：PF 和 PJ 的账户持有人，通过 Open Finance 的同意流程授权（同意由接收方/聚合商发起，账户持有人在 Banrisul 的授权端点确认；discovery 的 `authorization_endpoint` 在 Banrisul 域名下）；API 的调用方必须是 Open Finance 目录里的注册接收方（DREX 本身不是，需通过聚合商或成为注册接收方）。注意 Banrisul 的 OF 消费页展示的是“把数据分享给 Banrisul”（它是接收方），不能拿它证明 Banrisul 作为 transmissor 的行为；transmissor 的证据是目录与 discovery（见上）。

**结论（JSON 口径）**：`statement_api` 指 **Banrisul 自有的、面向账户持有人的流水 API**。公开 API 目录没有该产品，企业侧只有 FEBRABAN 200/240 文件，因此 JSON 记 `offered: "no"`、`carries_e2e: "unknown"`、`carries_counterparty: "unknown"`、`who: "unknown"`，`docs_url` 指向目录页作为“不存在”的证据。Banrisul **确实**通过 Open Finance Accounts API（v2.5.1，`/transactions` 与 `/transactions-current`）暴露交易：有 `transactionId`、`type=PIX`、`creditDebitType`、`transactionDateTime`、`transactionAmount`、`partieCnpjCpf`、`codeISPB`，**没有** `endToEndId`、`txid`、Pix key，也**没有**对手方姓名；能力见 §4.2 与 `open_finance` 字段。不要把这两者混为一谈：OF 是数据共享通道，不是 Banrisul 的账户流水 API。

---

## 5. 回单（comprovante）

### 5.1 公开的真实样本

`docs/research/receipt-layouts.md` 没有 Banrisul。本次找到两份公开的真实 PDF（都是 Banrisul 的 “Recibo de Pagamento”，含 E2E）：

1. **Venâncio Aires 市政门户**，67 页，2024-04-09 的批量付款回单：
   third-party upload (URL withheld)
2. **Câmara de Cruz Alta**，2023-08-23 等的回单，包含“付出”和“收到”两个方向：
   third-party upload (URL withheld)

两份都能被 `pdftotext` 直接提取，说明是 **PDF 文本层**，不是纯图片。样本来自企业/公共实体的网银（具体是 Office Banking 还是 Home Banking 未在文件里标注；从付款人是市政机构、有 NSU 和 “Tarifa do Pagador” 看，至少是企业渠道）。

### 5.2 版式（逐字字段）

```
Recibo de Pagamento
NSU:       00000000000000000000
Data:      09/04/2024
Hora:      14:08:27

ID Transação:                  E92702067202404091708xxxxxxxxxxx
Tarifa do Pagador:             R$ 0,00
Situação da Operação:          EFETIVADA
Descrição:                     .
Valor:                         R$ 351,56

Informações do Destinatário
Nome:                          FULANO DE TAL
CPF:                           ***.000.000-**
Instituição:                   CAIXA ECONOMICA FEDERAL

Informações do Pagador
Nome:                          PISO SALARIAL ENFERMAGEM
CNPJ:                          00.000.000/0000-00
Instituição:                   BANRISUL - BCO DO ESTADO DO RS S.A.
Agência:                       0000
Conta:                         0000000000

Em caso de dúvidas, entre em contato com o SAC Banrisul, informando o ID da transação.
SAC: 0800 6461515   OUVIDORIA: 0800 6442200
```

其他样本的差异：
- 金额有时是 `Valor Final:` 而不是 `Valor:`。
- `CNPJ:` 在一份样本的文本层里是 `CNP.):`（Câmara de Cruz Alta，2023-08-23），说明解析器不能只匹配 `CNPJ:` 四个字母。
- 文件里可能同时有 “Recibo de Pagamento” 和 “Comprovante de Transação Bancária”（后者是 Bradesco 的 TED 回单，不要混入 Banrisul 解析）。
- 收到的 Pix 也会用同一版式：Destinatário 是 Banrisul 客户，Pagador 是付款人；方向要靠 “Informações do Pagador/Destinatário” 的账户归属和上下文判断，不能只看字段名。

### 5.3 E2E 标签与断行

- 标签：**`ID Transação:`**（带冒号；`ID` 大写，`Transação` 有 ç 和 ã）。
- 值：与标签**同一行**，32 字符，`E` + 8 位 ISPB + 日期/时间/流水；样本中未被拆行。
- 页脚还有一句 “informando o ID da transação”，这是给客服的提示，不是第二个字段。
- 注意不要把 `NSU` 当成 E2E：NSU 是 20 位数字，`ID Transação` 是 32 字符的 E2E。

### 5.4 分享载体与邮件

- **PDF 文本层**：已确认（两份公开 PDF 均可 `pdftotext`）。
- **App 分享格式**：`unknown`。App 的 “Comprovantes” 菜单存在（`Anexo – Descrição dos Serviços disponíveis no Aplicativo Banrisul` 第 14 节，列了 Agendamentos、Créditos entre Contas、Créditos TED、Empréstimos、Pagamentos e Transferências、Recarga de Celular；<https://www.banrisul.com.br/bob/site/link/midias/48332_Anexo-Descricao-dos-Servicos-do-Aplicativo-Banrisul.pdf>），但官方没有说分享出来的是 PDF 还是图片。
- **邮件发送回单**：`unknown`。没有找到 Banrisul 官方“自动把回单发到邮箱”的说明；App 可能通过系统分享面板发邮件，但这不是“银行自动邮件回单”。

### 5.5 对解析器的含义

- 回单是 DREX 个人账户最现实的 E2E 来源：PDF 文本层直接可读，标签固定 `ID Transação:`。
- 企业账户的发出 Pix 也只能靠回单（第 3 节），所以同一个解析器要同时吃“付款回单”和“收款回单”。
- 需要容忍 `Valor`/`Valor Final`、`CNPJ:`/`CNP.):`、`CPF:`/`CNPJ/CPF:`、不同的 `Instituição` 名称、以及同一 PDF 中混入其他银行的回单。

---

## 6. Open Finance

### 6.1 是不是数据持有方/transmissor

**是**。证据：
- Open Finance 目录中 `BCO DO ESTADO DO RS S.A.`（`RegistrationId 92702067`）是 `Active`，有 `AuthorisationServer`，`Issuer: https://openbanking.banrisul.com.br`，`ApiResources` 里 `accounts v2.5.1`、`customers-personal v2.3.0`、`customers-business v2.3.0`、`consents v3.3.1`、`payments-consents v5.0.0` 均为 `Active`（<https://data.directory.openbankingbrasil.org.br/participants>）。
- Discovery document 的 `authorization_endpoint` 是 `https://ww14.banrisul.com.br/app/openfinancetransmissor`，`scopes_supported` 含 `accounts`、`consents`、`customers`（<https://openbanking.banrisul.com.br/.well-known/openid-configuration>）。
- Banrisul 的开发者门户有 “Compartilhamento de Dados” 产品，并说 “As APIs do Banrisul para o compartilhamento de dados e serviços já estão disponíveis”（<https://developers.banrisul.com.br/BPI/link/open-finance.html>）。

**摩擦点**：
- 目录里登记的 `DeveloperPortalUri` 是 `https://developers-openbanking.banrisul.com.br`，但该域名 **NXDOMAIN**（2026-12-08 实测 `getent hosts` 无解析）。Banrisul 主开发者门户的 Open Finance 页只链接到全国标准文档 `openfinancebrasil.atlassian.net`，没有 Banrisul 自己的 OF API 文档。也就是说，直连 OF 的公开文档入口是坏的；实际接入要走全国标准 + 目录 + 聚合商。
- OF 的 mTLS 主机是 `mtls-openbanking.banrisul.com.br`（目录里的 API endpoint），与 API Pix 的 `mtls-api` 不是同一套主机/证书。

### 6.2 聚合商覆盖（有开发者 API 的）

| 聚合商 | 是否列出 Banrisul | 证据 |
|---|---|---|
| **Pluggy** | 是。覆盖表 `Banrisul / Personal, Business`，Accounts、Transactions、Credit Cards、Investments、Inv. Transactions 全绿；2026-05 changelog 说 “Banrisul PJ disponível para todos os clientes”，并修复了 PJ 公司选择和历史同步 | <https://docs.pluggy.ai/docs/open-finance-institutions-coverage>；<https://docs.pluggy.ai/pt/changelog/2026.05> |
| **Belvo** | 是。`ofbanrisul_br_retail`（Varejo）和 `ofbanrisul_br_business`（Negócios）两行都在；两行的资源都是 Contas、Rendas、Proprietários、Despesas Recorrentes、Insights de Risco、Transações；`Em Beta = Sim`，`Dados Históricos = 12`（月） | <https://developers.belvo.com/pt-br/developer_resources/resources-available-institutions> |
| **Klavi** | 是。参与机构表三列 `Institution Code / Name / Business Type`，Banrisul 行是 `041 / Banrisul / BOTH`（PF + PJ） | <https://docs.klavi.ai/connect/participant-institutions> |
| **Openi** | 是。集成页写 “Banrisul tem contas PJ e PF entre as instituições disponíveis para conexão” | <https://openi.com.br/integracoes/banrisul> |
| **Celcoin** | `unknown`。Celcoin 的帮助文章只说“去 Open Finance 官网查”，没有逐行列出 Banrisul；其开发者文档的 brands 页面没有在公开 HTML 中出现 Banrisul | <https://suporte.celcoin.com.br/hc/pt-br/articles/8014476762651-Quais-institui%C3%A7%C3%B5es-participam-do-Open-Finance> |

注意：Pluggy 的 PJ 连接是 2026-05 才全量开放；如果 DREX 部署在更早的快照上，PJ 覆盖可能不同。

---

## 7. 费用与摩擦（按公开资料）

### 7.1 交易费

**PJ 费率表**（2026-09 版，Vigência 30/09/2026；<https://www.banrisul.com.br/bob/site/link/midias/59108_Tabela-de-Tarifas-de-Produtos-e-Servicos-Banrisul-Pessoa-Juridica-092026.pdf>）：

| 项目 | 计费 | 费率 |
|---|---|---|
| Transferência PIX（para outras Instituições） | 每笔 | 0,99% do valor，最高 R$ 10,00 |
| Transferência PIX（Banrisul → Banrisul） | 每笔 | ISENTO |
| Recebíveis Pix（Compra, Cobrança e Automático） | 每 evento | 0,99% do valor，最高 R$ 140,00 |
| Pix Saque e Pix Troco | 每 saque | R$ 2,50 |

**PF 费率表**（2025-09 版；<https://banrisul.com.br/bob/site/link/midias/48376_Tabela-de-Tarifas-de-Produtos-e-Servicos-Banrisul-Pessoa-Fisica-Vigencia-a-partir-de-Setembro-de-2025.pdf>）只列了 `Pix Saque e Pix Troco` R$ 2,50；没有列 Pix 转账/收款费。`Pix Empresa` 页面进一步写 “As tarifas Pix estão incluídas em todas as Cestas de Benefícios PJ. E você que é PF, MEI ou EI, ainda tem isenção da tarifa Pix!”（<https://lp.banrisul.com.br/bdg/link/pix-empresa.html>）。

**API Pix 本身的月费/接入费**：没有公开价目。费率表里没有 “API Pix” 行；只能推断 API 收款落到 `Recebíveis Pix (Cobrança)` 的 0,99%（上限 R$140），但这是**推断**，列入 Unverified。

### 7.2 合同与上线摩擦

- **必须先是 Banrisul 客户**，且 API Pix 走 Pix Cobrança 的 recebedor 注册；没有自助注册。
- **路径 A（新客户/未注册 Pix Cobrança）**：联系支行/客户经理，提交 CNPJ，签 Pix Cobrança，再由支行把客户注册到 API Pix 并生成 Portal do Desenvolvedor 的凭据（`client_id`/`client_secret`）。来源：Pix Cobrança 手册第 12–13 页。
- **路径 B（已是 Pix Cobrança recebedor）**：发邮件到 `api@banrisul.com.br`，提供 CNPJ、razão social、联系人姓名、邮箱，启动 adesão。来源同上。
- **客户端证书**：客户生成 RSA ≥2048 + CSR（CN=CNPJ），发给 Banrisul，Banrisul 返回证书；没有自助 portal 下载证书的说明。来源：集成手册 v1.5 第 7 页、Anexo A。
- **Portal do Desenvolvedor**：注册 → 审批 → 收到 client_id/secret → 读文档 → sandbox → 申请生产释放（<https://developers.banrisul.com.br/BPI/link/catalogo-apis.html> 的 FAQ）。没有公布审批 SLA。
- **替代/沙箱门户的 TLS 问题**：`https://developersdev.banrisul.com.br/pages/apis.html` 在 2026-12-08 用系统 CA 校验失败（`unable to get local issuer certificate`），且它链接的 `api-pix-v2.8.1.html` 在主门户返回 404；主门户的 `api-pix-v2.10.0.html` 正常。这不是生产 API 的问题，但会增加接入时的文档摩擦。
- **时间**：没有公开的“从申请到生产”天数。ACBr 论坛的第三方集成者从 2024-05 拿到测试凭据，到生产还要 Portal 凭据和 CSR/PFX；不能据此给出 SLA（<https://www.projetoacbr.com.br/forum/topic/77186-pix-banrisul-alguma-previs%C3%A3o/page/2/>）。

---

## 8. DREX 需要做什么

### 8.1 个人账户（PF）的最佳路径

1. **回单解析**（主路径）：把 Banrisul 的 “Recibo de Pagamento” PDF 文本层接进 `POST /v1/ingest/receipt`；识别 `ID Transação:`，映射 `endToEndId`；识别 `Data:` + `Hora:`、`Valor`/`Valor Final`、`Informações do Pagador/Destinatário` 的 `Nome`、`CPF`/`CNPJ`、`Instituição`；按付款人/收款人账户归属判断方向。
2. **Open Finance**（补充）：通过 Pluggy / Belvo / Klavi / Openi 拉 Banrisul 的 Accounts/Transactions，生成**未确认**条目；这些行没有 E2E，只能靠金额、时间、对手方文档/ISPB 与回单做链接。Pluggy 的 PJ 连接 2026-05 才全量开放，PF 更早。
3. **不要承诺“全量自动”**：PF 没有公开 API Pix；回单是手动分享，Open Finance 是同意 + 聚合商。

### 8.2 企业账户（PJ）的最佳路径

1. **API Pix 收款**：OAuth2 `client_credentials` + mTLS（Banrisul 签发的客户端证书），scope `pix.read`/`webhook.read`/`webhook.write`；按 chave 注册 `PUT /webhook/{chave}`；接收 `POST {webhookUrl}/pix`，body 是 `{"pix":[...]}`。
2. **`GET /pix` 轮询兜底**：webhook 只通知带 `txid` 的 Pix；必须用 `inicio`/`fim` + `paginaAtual`/`itensPorPagina` 翻页，按 `endToEndId` 去重。窗口上限和保留期未知，先按 30 天窗口分批拉。
3. **发出的 Pix**：没有 API；用回单 PDF（`ID Transação:`）或 Open Finance（无 E2E，只能未确认）。
4. **流水**：Open Finance Accounts API（`/transactions` 12 个月、`/transactions-current` 7 天）；没有自有流水 API；FEBRABAN 200/240 文件不带 E2E。

### 8.3 具体工作项（可直接拆 ticket）

- [ ] **回单解析器**：新增 Banrisul layout，标签 `ID Transação:`；兼容 `Valor`/`Valor Final`、`CNPJ:`/`CNP.):`、`CPF:`/`CNPJ/CPF:`、`Data:`+`Hora:` 分离、`Instituição:` 名称、页脚 “informando o ID da transação”；同一 PDF 可能混入 Bradesco 的 “Comprovante de Transação Bancária”，要按标题/字段过滤。
- [ ] **API Pix 认证**：实现 `POST https://mtls-api.banrisul.com.br/auth/oauth/v2/token`，Basic `client_id:client_secret`，`grant_type=client_credentials`，scope 至少 `pix.read webhook.read webhook.write`；token TTL 3600 s；mTLS 客户端证书用 Banrisul 签发的 `.pfx`（RSA ≥2048，CN=CNPJ）。
- [ ] **Webhook 接收端**：要求 mTLS；校验 Banrisul 回调证书 CN `mtls-api.banrisul.com.br`（生产）/ `mtls-api-h.banrisul.com.br`（homolog），公共 CA 链；没有 IP allowlist/header token/HMAC 可依赖；body 按 `{"pix":[...]}` 解析；实现幂等 upsert（`endToEndId` 唯一）。
- [ ] **Webhook 注册器**：`PUT /pix/api-mtls/webhook/{chave}`，body `{"webhookUrl": ...}`；`GET`/`DELETE`/`GET /webhook` 管理；每个 Pix key 一次；注意手册示例的 `POST /webhook` 是错的，用 `PUT /webhook/{chave}`。
- [ ] **`GET /pix` puller**：参数 `inicio`、`fim`、`txid`、`txIdPresente`、`devolucaoPresente`、`cpf`、`cnpj`、`paginaAtual`、`itensPorPagina`；响应 `parametros.paginacao` + `pix[]`；`valor` 字符串转分；`horario` RFC3339；`devolucoes[]` 映射退款；按 `endToEndId` 去重。
- [ ] **Open Finance 适配器**：Banrisul 的 OF Accounts v2.5.1；映射 `transactionId`（不是 E2E）、`type=PIX`、`creditDebitType`、`transactionDateTime`、`transactionAmount`、`partieCnpjCpf`、`codeISPB`；没有对手方姓名；生成未确认条目并等待回单/API 链接。
- [ ] **身份表修正（仓库，不在本 lane 写）**：把 `short_name: "Banrisul"` 从 `92934215` 移到 `92702067`；`92934215` 可标 `Banrisul Pagamentos`。同时保留两行，因为 API 证书示例的 CN 可能是 IP 的 CNPJ。
- [ ] **E2E 前缀规则**：不要把 `E92702067`/`E92934215` 前缀当成“本行账户”；前缀是付款方 PSP；回单解析只信 `ID Transação` 的值，不靠前缀。
- [ ] **个人账户的 OCR 兜底**：如果 App 分享的是图片（未知），保留 OCR；PDF 文本层优先。
- [ ] **文档/契约**：在 receipt 解析器里记录 Banrisul 的 `ID Transação:` 标签；在 API 连接器里记录 `mtls-api` 主机和 `/pix/api-mtls` 前缀；不要用 OpenAPI 里的占位 tokenUrl。

---

## Unverified（未从一手来源确认）

1. **PF/CPF 能否获得 API Pix 凭据**：产品页/新闻稿只对 PJ；Pix Cobrança 手册的 API 接入段要求 CNPJ；但集成手册允许证书 CN 用 CPF。没有一份 Banrisul 文档明确说“PF 可以/不可以”。
2. **API Pix 的合同/证书实体是 92702067 还是 92934215**：手册 Anexo A 的示例证书 CN 是 `92934215000106`（IP 的 CNPJ），但门户页脚和正文都写 Banrisul 银行；没有合同样本。
3. **`GET /pix` 的最大查询窗口**：文档没有上限；手册只示例 30 天。`itensPorPagina` 的最大值也未写。
4. **`GET /pix` 的保留期**：文档没有说 API 能查多久；银行内部保留期不能当作 API 可查期。
5. **Webhook 的重试/退避策略**：Banrisul 没写；BCB 2.10.0 把 SLA 留给 PSP。DREX 必须轮询兜底。
6. **回调证书的具体 CA/链**：手册只说“autoridades certificadoras amplamente reconhecidas”，没有 CA 名称、pinning 或 IP 段。
7. **App（PF）回单的分享格式与标签**：只观察到企业渠道的 PDF 文本层和 `ID Transação:`；App 可能用图片/不同标签。
8. **是否自动邮件回单**：没有官方说明。
9. **是否存在私有的、非公开的流水 API**：公开目录没有 Extrato/Conta 产品；不能证明私有企业 API 不存在。
10. **Celcoin 是否支持 Banrisul**：公开帮助文章没有逐行列出；开发者文档没有在公开 HTML 中出现 Banrisul。
11. **API Pix 收款是否按 `Recebíveis Pix (Cobrança)` 的 0,99%（上限 R$140）计费**：费率表没有 “API Pix” 行；这是按产品归类推断。
12. **从申请到生产的时间/最低合同**：没有公开 SLA 或最低月费。
13. **MEI 是否能直接用 API Pix**：MEI 有 CNPJ，Pix Cobrança 明确支持 MEI；API Pix 文档没有单独提 MEI，只能按“CNPJ 客户”推断。
14. **`92934215` 作为收款方时是否也会生成 `E92934215…` 的 E2E**：没有公开样本；E2E 前缀由付款方 PSP 生成，不能拿 Banrisul 的回单反推 IP 的行为。
15. **是否存在私有的 Pix 发送 API/webhook**：公开目录和 API Pix 规范都没有；App/Office Banking 能给客户看历史，但不能证明没有私有的企业 API。
16. **是否存在私有的账户流水 API**：结论“没有”来自公开 API 目录的缺席，不能证明合同客户拿不到私有 API。
17. **流水/回单的 E2E 与对手方字段**：因为没有自有流水 API，`statement_api.carries_e2e`/`carries_counterparty` 记 `unknown`；Open Finance 明确没有 E2E、也没有对手方姓名，只有文档与 ISPB。
18. **`sent_pix` 的四个 unknown**：`carries_e2e`、`can_list_history`、`webhook`、`who` 无法从“不存在的 API”确认；`sent_pix.api = "no"` 的依据是公开 API 目录与 API Pix 2.10.0 的路径表（§3.1），不是对私有系统的反证。

---

## 附：本次用到的关键 URL（便于复核）

- BCB Pix 参与者 CSV/PDF（2026-12-07）：<https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix/lista-participantes-instituicoes-em-adesao-pix-20261207.csv>、<https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix_pdf/lista-participantes-instituicoes-em-adesao-pix-20261207.pdf>
- BCB STR：<https://www.bcb.gov.br/content/estabilidadefinanceira/str1/ParticipantesSTR.csv>
- Banrisul API Pix 2.10.0：<https://developers.banrisul.com.br/pages/docs/clientes-banrisul/api-pix-v2.10.0.html>
- Banrisul API Pix 产品页：<https://developers.banrisul.com.br/BPI/link/api-pix.html>
- Banrisul API 目录：<https://developers.banrisul.com.br/BPI/link/catalogo-apis.html>
- Banrisul 集成手册 v1.5（公开副本）：<https://drive.google.com/file/d/1BqBoJ_nhv63Ma7QXFZSG_6UD9xtQ_ECQ/view>
- Pix Cobrança 手册：<https://www.banrisul.com.br/bob/site/link/midias/55084_Manual-Pix-Cobranca-para-Recebedores.pdf>
- ACBr 论坛（测试凭据/CSR/PFX）：<https://www.projetoacbr.com.br/forum/topic/77186-pix-banrisul-alguma-previs%C3%A3o/>
- 真实回单：<https://portal.venancioaires.rs.gov.br/arquivo?link=51339>、<https://camaracrz.rs.gov.br/system/filemanager/files/diarias_anexos_241_229_1701801839.pdf>
- Open Finance 目录：<https://data.directory.openbankingbrasil.org.br/participants>
- Banrisul OF discovery：<https://openbanking.banrisul.com.br/.well-known/openid-configuration>
- OF Accounts 2.5.1：<https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml>
- Pluggy、Belvo、Klavi、Openi：见第 6 节表格内链接
