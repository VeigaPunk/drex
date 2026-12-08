# Stone（Stone Pagamentos / Conta Stone / Ton）

- 采集日期：2026-12-07
- 范围：Stone 集团在巴西的 Pix 账户与 API；只读侦察，不改仓库。
- 证据约定：`copied` = 官方页面/官方 OpenAPI 原文；`observed` = 本次实际 HTTP 探测；`ocr`/`inferred` 会显式标注。
- 结论先行：Stone 面向**账户持有人**公开的银行 API 只有「Conta Stone: Extrato」，**没有 endToEndId**；面向**TEF House 合作方**有一版 beta 的 BCB 标准 API Pix（仅 Sandbox，生产「em breve」），回调是标准 `{"pix":[…]}`；另有一套**官方但已停止维护文档**的 OpenBank API（`api.openbank.stone.com.br`），其 Pix 列表/详情/回执接口带 `end_to_end_id`，但开通是人工合作模式。

---

## 1. 身份：法律实体、ISPB、客群

### 1.1 账户持有人实际开户的实体

| 名称 | 证据 |
|---|---|
| **STONE IP S.A.**，ISPB **16501555**，COMPE **197** | ISPB `16501555` 见 BCB 参与者数据（本仓库 `server/data/participants.json`）与 Open Finance 目录的 `RegistrationId`；COMPE `197` 见 Stone 帮助中心（TED 号码）与 Klavi 参与者表。 |
| **STONE INSTITUIÇÃO DE PAGAMENTO S.A.**，CNPJ **16.501.555/0001-57** | Stone DevCenter 页脚；Stone 合同页；Ton 页脚。 |
| **STONE PAGAMENTOS S.A.**（注册/展示名） | Open Finance Brasil 目录 `OrganisationName`/`RegisteredName`；Open Finance Brasil「Quem participa」列表。其 `LegalEntityName` 同时写为 `STONE INSTITUIÇÃO DE PAGAMENTO S.A.`。 |

- Open Finance 目录中 Stone 的授权服务器 `CustomerFriendlyName` 是 **"Stone e Ton"**，`Issuer = https://external.openfinance.stone.com.br`，`RegistrationNumber = 16501555000157`，`RegistrationId = 16501555`：<https://data.directory.openbankingbrasil.org.br/participants>（JSON 中 `OrganisationName` 为 `STONE PAGAMENTOS S.A.` 的对象）。
- BCB 的 Pix 参与者清单只有一条 Stone：`16501555 STONE IP S.A.`；`server/data/participants.json` 中 `STONE` 仅此一条（837 条总量）。
- 合同页列出的集团实体还有 `Stone Sociedade de Crédito Direto S.A.`、`MNLT S.A.`、`Stone SCFI`，但它们在 `participants.json` 中没有 ISPB，**不是** Pix 账户发行方：<https://docs.stone.com.br/contrato-stone/>。

### 1.2 品牌与客群

- 费率表原文把账户持有人写成「titulares de conta de pagamento (**Conta Stone, sob as marcas Stone, Ton ou Pagar.me**)」——Ton 与 Pagar.me 是同一支付账户牌照下的品牌：<https://docs.stone.com.br/wp-content/uploads/2026/05/Tabela-de-Tarifas-e-Taxas.pdf>（第 1 页）。
- Ton 官网页脚同样是 `Stone Instituição de Pagamento S.A. CNPJ 16.501.555/0001-57`：<https://ton.com.br>。
- Stone 的 Conta PJ FAQ 明确：**没有 CNPJ 的客户会被转到 Conta Ton**（「Se você não possui CNPJ e deseja uma conta Pessoa Física, o sistema te direcionará automaticamente para a Conta Ton」）：<https://www.stone.com.br/conta-pj>。
- Ton 官网写「Conta digital grátis … **Para quem é PF e PJ**」，并把「Conta MEI」列为产品：<https://ton.com.br>。

**结论**：`segments.personal = true`（以 Ton 品牌提供 PF 账户），`segments.company = true`（Conta Stone PJ、Ton PJ/MEI）。账户发行实体统一为 STONE INSTITUIÇÃO DE PAGAMENTO S.A.（ISPB 16501555）。

### 1.3 命名陷阱

- 「Stone Pagamentos S.A.」是旧名/注册名；「Stone Instituição de Pagamento S.A.」是当前法人名；BCB 的短名是「STONE IP S.A.」。三者同一 CNPJ/ISPB，不要当成三家机构。

---

## 2. Banco Central API Pix（收款侧）

### 2.1 对普通账户持有人：没有公开的 API Pix

- Stone DevCenter 的 API 目录只有 6 个 API：Chargeback、**Conta Stone: Extrato**、Pagar.me v5（legacy）、Stone Catalog、Stone Online（legacy）、Stone Tax：<https://devcenter.stone.com.br/catalog>。
- 目录里没有 `/cob`、`/cobv`、`/webhook` 这类 BCB 标准 API Pix 的条目；`GET /v1/accounts/statement` 是唯一 Banking API（见 §4）。
- 因此，**个人（Ton）与普通 PJ 账户持有人拿不到收款 webhook / `GET /pix`**；能拿到的只有 §2.2 的合作方通道。

### 2.2 对 TEF House / 合作方：BCB 标准 API Pix（beta，仅 Sandbox）

官方页面：<https://devcenter.stone.com.br/pix-api-para-tef-houses>

- 定位原文：「Esta documentação é voltada às **TEF Houses parceiras** da Stone」；「A API Padrão de Pix da Stone segue a especificação da API Pix do Banco Central … Com ela, o parceiro cria e acompanha cobranças Pix **em nome do lojista**」。
- 状态：「**beta** … disponível **somente no Sandbox** (`https://sdx.api.stone.com.br`). **A produção entra em breve**」；生产域名写作 `https://mtls.api.stone.com.br (em breve)`。
- 前置条件：成为 Stone 认证的 TEF House 合作方；持有 Stone 下发的两套凭据（Gerenciais / Transacionais）；商户（lojista）已同意；由合作方自行收集商户的**随机 Pix 密钥**（同意书不带密钥）。

**凭据与 OAuth（与 BCB 标准不同）**

- 管理 Token：`POST {base_url}/auth/realms/payments/oauth2/token`，`grant_type=client_credentials`、`client_id`、`client_secret`；返回 `access_token`、`expires_in`、`token_type`。
- 交易 Token：合作方用管理 Token 调 `POST /v1/auth/consents/partner` 创建同意；Stone 通过 `webhookUrl` 通知同意结果（username/password）；合作方再用这组凭据换 `id_token`，作为 `Authorization: Bearer {token_transacional}`。
- 没有公开 OAuth scope 列表；这与 BCB 标准的 `pix.read` / `webhook.write` scope 模型不同。
- 来源：<https://devcenter.stone.com.br/pix-api-para-tef-houses-consentimento>。

**mTLS / 证书**

- 生产：所有 API 调用（cobranças、Pix、webhook 注册）都要求 **mTLS**，证书由 **Stone 签发**：合作方生成密钥对与 CSR，只把 CSR 交给 Stone，Stone 签名后返回 `.crt`；私钥不出本地。
- Sandbox：不需要证书；可用 `https://mtls.sdx.api.stone.com.br` 测试自己的证书。
- 证书不是 ICP-Brasil e-CNPJ 的表述；文档只写「emitido pela Stone」。
- 来源：<https://devcenter.stone.com.br/pix-api-para-tef-houses#certificado-de-cliente-para-o-mtls>。

**端点（全部在 `/v2` 下）**

| 方法 | 路径 | 作用 | 来源 |
|---|---|---|---|
| PUT | `/v2/cob/{txid}` | 创建即时 cobrança（txid 26–35 位字母数字） | <https://devcenter.stone.com.br/pix-api-para-tef-houses-cobrancas> |
| PATCH | `/v2/cob/{txid}` | 修改/移除（仅 `REMOVIDA_PELO_USUARIO_RECEBEDOR`） | 同上 |
| GET | `/v2/cob/{txid}` | 查询 | 同上 |
| GET | `/v2/cob` | 按期间列出 cobranças | 同上 |
| POST | `/v2/cob/{txid}/mock` | 仅 Sandbox：模拟支付 | 同上 |
| PUT | `/v2/webhook/{chave}` | 注册/更新某 Pix 密钥的 webhook | <https://devcenter.stone.com.br/pix-api-para-tef-houses-webhook> |
| GET | `/v2/webhook/{chave}` | 查询 | 同上 |
| DELETE | `/v2/webhook/{chave}` | 取消 | 同上 |
| GET | `/v2/webhook` | 列出 webhook | 同上 |
| GET | `/v2/pix` | 按期间列出收到的 Pix | <https://devcenter.stone.com.br/pix-api-para-tef-houses-devolucao> |
| PUT | `/v2/pix/{e2eid}/devolucao/{id}` | 请求退款（全额/部分） | 同上 |
| GET | `/v2/pix/{e2eid}/devolucao/{id}` | 查询退款 | 同上 |

**Webhook 注册与认证**

- 按 **Pix 密钥**注册；`webhookUrl` 必须是 HTTPS。Stone 会在注册的 URL 末尾追加 `/pix` 再 POST（例：`https://seu-backend/webhook` → `https://seu-backend/webhook/pix`）。
- 回调**没有签名、没有 token**（原文：「A Stone envia o POST com `Content-Type: application/json; charset=utf-8` e **sem assinatura nem token de autenticação**」）；生产靠 **mTLS**（Stone 出示客户证书；文档说通知也遵循 BCB 标准，BCB 标准对回调要求 mTLS）。
- 官方建议：不要只信回调，收到后调 `GET /v2/cob/{txid}` 确认 `status=CONCLUIDA`；使用难以猜测的 URL。
- 重试：非 200 时「até **3 tentativas**」；同一个通知可能带多个 Pix。
- 只通知**关联了 `txid`** 的 Pix（即合作方创建的 cobrança），以及这些 Pix 的退款达到最终状态 `DEVOLVIDO` / `NAO_REALIZADO`。
- Sandbox 特例：`disableMtls: true`（仅 Sandbox，GET 不回显）。
- 来源：<https://devcenter.stone.com.br/pix-api-para-tef-houses-webhook>。

**回调 body：与 BCB 标准的差异**

Sandbox 示例（原文）：

```json
{
  "pix": [
    {
      "devolucoes": [],
      "endToEndId": "E18236120592611162129yXdWkHg0Z6l",
      "horario": "2026-11-16T21:29:57.982Z",
      "infoPagador": "Serviço realizado.",
      "txid": "e9178d04a90f4af08c2def191ae43des",
      "valor": "10.00"
    }
  ]
}
```

- **envelope 与字段名完全同 BCB 标准**（`pix[]`，`endToEndId`/`txid`/`valor`/`horario`/`infoPagador`/`devolucoes`），没有改名字段、没有额外顶层字段。
- Stone 明确说「O aviso traz **só esses campos**. Os demais da especificação do Bacen (`chave`, `componentesValor`) podem não vir」；BCB 2.11.0-rc1 的 `Pix` schema 里这些字段本来就是 optional（required 只有 `endToEndId`、`valor`、`horario`），所以这是**合规的子集**，不是破坏性偏差。
- BCB 标准本身也规定「Somente Pix associados a um txid serão notificados」和回调路径 `{webhookUrl}/pix`，因此 `/pix` 后缀与「只通知 txid」**不是** Stone 的偏差：<https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml>（`/webhook/{chave}` 的 `callbacks`）。
- 真正的实现差异在：**自定义 OAuth/同意流程、Stone 签发客户端证书、3 次重试**（BCB 把回调 SLA 留给各 PSP，不规定重试次数）。

**收款列表 `GET /v2/pix`**

- `inicio`、`fim` 都**必填**（RFC 3339）；支持 `txid`、`txIdPresente`、`devolucaoPresente`、`cpf`、`cnpj`、`finalidadeMED`；分页 `paginacao.paginaAtual`、`paginacao.itensPorPagina`（默认 100）。
- 返回 `parametros` + `pix[]`，每项 `endToEndId`、`txid`、`valor`、`horario`、`devolucoes`；`chave`、`infoPagador`、`componentesValor` 可能不返回。
- Sandbox：分页计数是字符串（`"100"`），不是整数；列表里的 `horario` 不带毫秒。
- 文档提醒：列表**可能包含合作方没有创建的 cobrança 的 Pix**，只应把自己创建的 `txid` 当作自己的。
- **最大窗口与保留期：Stone 文档没有写**；BCB 2.11.0-rc1 的 `GET /pix` 也没有规定最大跨度或保留期（`Inicio`/`Fim` 只描述过滤语义）。→ unknown（见 Unverified）。
- 来源：<https://devcenter.stone.com.br/pix-api-para-tef-houses-devolucao>。

**谁能用**

- 只有 Stone 认证的 **TEF House 合作方**（公司），代表商户创建收款；**个人 / Ton PF 账户不能**直接申请。
- 商户可以是公司或 MEI，但拿到凭据的是合作方，不是商户本人。
- 生产尚不可用（「em breve」，2026-12-07 抓取时）。

### 2.3 目录里没有、changelog 里出现的 `/v1/pix/{e2e}/refunds`

- DevCenter changelog 写「2026-02-01: **Novo:** Endpoint `/v1/pix/{e2e}/refunds` (devolução parcial)」：<https://devcenter.stone.com.br/changelog>。
- 但 2026-12-07 实际探测 `https://api.stone.com.br/v1/pix/E0000000020210101000000000000000/refunds` 返回 **404** `{"message":"no Route matched with those values"}`；`/v1/charges` 返回 401，`/v1/zzz-nonsense` 返回 404——说明该路由当时未部署，且目录里没有对应文档页。
- 结论：**不能把 changelog 当作可用性证据**；该端点状态为 unknown/未上线。

### 2.4 统一 API 的 “Foundations” 页面与真实 Extrato 矛盾

- `foundations-auth` 声称「mTLS — obrigatório em Banking：endpoints regulados pelo BCB (Pix recebido, transferências, abertura de conta) exigem certificado digital ICP-Brasil A1 ou A3」，并给出 scope `banking.read` / `banking.write`：<https://devcenter.stone.com.br/foundations-auth>。
- 但 `GET /v1/accounts/statement` 的 OpenAPI 只声明 `basicAuth (http)`，且 2026-12-07 无客户端证书直接请求 `https://api.stone.com.br/v1/accounts/statement` 得到 **401 JSON**（不是 TLS 握手失败），说明该端点**没有**强制 mTLS。
- 结论：Foundations 页面是营销/占位内容（`/getting-started` 甚至整页 Lorem ipsum：<https://devcenter.stone.com.br/getting-started>），**不能作为 Extrato 的认证依据**；以 OpenAPI 为准。

---

## 3. 账户持有人发出的 Pix（含 endToEndId）

### 3.1 当前的 Conta Stone Extrato：有发出 Pix，但没有 e2e

- `GET /v1/accounts/statement` 的 `type` 已知值包含 `outbound_pix`、`pix_payment`、`pix_payment_pos`（文档明确说列表非穷举），方向由 `operation`（`debit`/`credit`）表示，不要用 `type` 推方向。
- `Transaction` schema 的字段是 `id`、`account_id`、`amount`、`fee_amount`、`operation_amount`、`created_at`、`created_at_ts`、`operation_id`、`operation`、`type`、`balance_after`、`balance_before`、`title`、`subtitle`、`counterparty_agent`；**没有 `end_to_end_id`**，`operation_id` 是 `format: uuid`（不是 32 位 e2e）。
- 来源：<https://devcenter.stone.com.br/apis/banking-statement/versions/6cf07218-05b9-47de-a54e-a2fcbd87ce72>（OpenAPI 3.0.3，v1.0.0，2026-12-07 抓取）。

### 3.2 旧的 Stone OpenBank / Stone Banking API：有 e2e，可列表、可查详情、有 webhook

这套 API 的文档源在 Stone 官方 GitHub 组织（`stone-co/stone-api-docs`，最后一次提交 `b7878e97`，2023-11-10）：<https://github.com/stone-co/stone-api-docs>。
线上文档域名 `docs.openbank.stone.com.br` 现已 **NXDOMAIN**（2026-12-07 实测），但 API 主机 `api.openbank.stone.com.br` / `sandbox-api.openbank.stone.com.br` 仍解析并返回 401 JSON；注意该主机的**任意** `/api/v1/*` 路径（包括 `/api/v1/zzz-nonsense-xyz`）都返回 401，所以 401 只能证明有鉴权网关，不能证明路由仍存在。

**发送 Pix 的端点**

| 方法 | 路径 | 说明 | 来源 |
|---|---|---|---|
| POST | `/api/v1/pix/outbound_pix_payments` | 创建待确认的 Pix（QR Code 数据） | <https://github.com/stone-co/stone-api-docs/blob/master/content/pt/docs/referencia-da-api/pix/apis-stone/pagamento/criar-pagamento-pendente/_index.md> |
| POST | `/api/v1/pix/outbound_pix_payments/{id}/actions/confirm` | 确认待确认 Pix | <https://github.com/stone-co/stone-api-docs/blob/master/content/pt/docs/referencia-da-api/pix/apis-stone/pagamento/confirmar-pagamento-pendente/_index.md> |
| GET | `/api/v1/pix/outbound_pix_payments/{id}/` | 详情，响应含 **`end_to_end_id`**（示例 `E16501555202108251323909dcb109d4`） | <https://github.com/stone-co/stone-api-docs/blob/master/content/pt/docs/referencia-da-api/pix/apis-stone/pagamento/detalhar-pix-enviado/_index.md> |
| GET | `/api/v1/pix/{account_id}/pix_payments` | **统一列表**：`outbound_pix_payment`、`inbound_pix_payment`、`refund_for_outbound_pix_payment`、`refund_for_inbound_pix_payment`；支持按 `end_to_end_ids`、`transaction_ids`、`keys` 过滤，`limit`/`before`/`after` 游标 | <https://github.com/stone-co/stone-api-docs/blob/master/content/pt/docs/referencia-da-api/pix/apis-stone/pagamento/listar-pagamentos/_index.md> |
| GET | `/api/v1/pix/{e2eid}` | 按 e2e 查询收到的 Pix（页面标 draft，2021-09 最后修改） | <https://github.com/stone-co/stone-api-docs/blob/master/content/pt/docs/referencia-da-api/pix/apis-stone/recebimento/consultar-pix-por-e2eid/_index.md> |

列表项字段（原文示例）包含 `end_to_end_id`、`type`、`amount`、`status`、`source`/`target`（entity name/document/document_type、institution ispb/name）、`transaction_id`、`refunded_amount`；退款项含 `return_id`（`D…`）、`reason`、`outbound_pix_payment_id`。这能满足 DREX 的“按 e2e 去重”身份要求。

**Webhook**

- 事件：`pix_outbound_payment_created`、`pix_outbound_payment_money_reserved`、`pix_outbound_payment_failed`、`pix_outbound_payment_settled`、`pix_outbound_payment_refunded`；收款侧 `pix_inbound_payment_received`、`inbound_pix_payment` 等。
- 载荷是 JWE（`encrypted_body`，RSA-OAEP-256 + A256GCM）+ 内层 JWS（RS256）；header 有 `x-stone-webhook-event-id`、`x-stone-webhook-event-type`；重试最多 **50 次**，异步、无固定间隔；`target_data` 里带 `end_to_end_id`（发货 Pix 示例如此）。
- 来源：<https://github.com/stone-co/stone-api-docs/blob/master/content/pt/docs/guias/WEBHOOKS/_index.md>、<https://github.com/stone-co/stone-api-docs/blob/master/content/pt/docs/guias/WEBHOOKS/pix_outbound_payment_created.json>。

**认证**

- 应用生成 RSA 4096 密钥对，自签 JWT（`exp` ≤ 15 分钟，`aud` 为 `https://accounts.openbank.stone.com.br/auth/realms/stone_bank` 或 sandbox 对应域），用私钥签名；Stone 用事先登记的公钥验证，换 Access Token（Bearer）。不是 mTLS，也不是 client_credentials。
- 来源：<https://github.com/stone-co/stone-api-docs/blob/master/content/pt/docs/guias/TOKEN-DE-ACESSO/_index.md>。

**开通方式**

- 必须先填商业合作表单（Pipefy），由 Stone 合作团队联系；「Por enquanto, ainda **não estamos realizando onboarding de parceiros em autosserviço**」；Sandbox → Homologação（Stone 陪同执行全部动作）→ Produção（重新提交生产公钥、生成生产 ClientID）。生产访问只有在 Sandbox 测试和 Homologação 通过后才开放。
- 来源：<https://github.com/stone-co/stone-api-docs/blob/master/content/pt/docs/guias/STONE-OPEN-BANKING/_index.md>。

**这套 API 是否还算“现行产品”？**

- 文档域名已消失、DevCenter 目录不再列它、官方仓库最后更新 2023-11-10；因此**不能把它当成所有客户都能开的能力**。但它是 Stone 官方文档明确写出的唯一“可列表、带 e2e 的 Pix API”，且主机还在响应鉴权。
- 结论：对已有合作关系的公司账户，它是可谈判路径；对新客户，availability = unknown。

### 3.3 Open Finance 发起支付（不是账户 App 发出的 Pix）

- Stone 作为 Open Finance 的支付发起接收方（detentora），在目录里有 `payments-pix 5.0.0`、`payments-consents 5.0.0`、`payments-pix-recurring-payments 2.2.1` 等资源，端点为 `https://mtls-api.openfinance.stone.com.br/open-banking/payments/v5/pix/payments`。
- Open Finance 的 Payments API 5.0.0 确实使用 `endToEndId`（`/pix/payments` 请求体）：<https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_payment_initiation_-_open_finance_brasil/5.0.0.yaml>。
- 但那是**第三方通过 consent 发起的支付**，不是账户持有人在 Stone/Ton App 里手动发的 Pix；不能用来枚举历史发出 Pix。

---

## 4. Extrato（账单）API

### 4.1 现行 Conta Stone Extrato

- 端点：`GET https://api.stone.com.br/v1/accounts/statement`（生产）/ `https://sdx.api.stone.com.br/v1/accounts/statement`（Sandbox）。
- 认证：HTTP **Basic**；文档只说用 API Key，账户由 API Key 推导（`payment_account_id` 不在 URL），没有写用户名/密码的具体编码。同类 Basic 在 Conciliação 文档里写成 user=chave、password=vazio（<https://devcenter.stone.com.br/conciliacao-pix-solicitacao-de-arquivo>），但 Extrato 文档没有确认这一点。OpenAPI `security: basicAuth`。
- 分页：`after`/`before`/`limit`（1–100，默认 25）。
- 过滤：`start_datetime`、`end_datetime`、`created_at_start`、`created_at_end`、`type`（`inbound_pix`、`outbound_pix`、`pix_payment`、`pix_payment_pos`、`internal`、`investment`、`generic`，非穷举）、`operation`（`credit`/`debit`）。
- 响应：`{"cursor":{after,before,limit},"data":[Transaction…]}`。
- `Transaction` 字段：`id`、`account_id`、`amount`（centavos，int64）、`fee_amount`、`operation_amount`、`created_at`、`created_at_ts`、`operation_id`（uuid）、`operation`、`type`、`balance_after`、`balance_before`、`title`、`subtitle`、`counterparty_agent`。
- `counterparty_agent` 字段：
  - 注意：它**不在** `Transaction.required` 里（required 只有 `id`、`account_id`、`amount`、`operation`、`type`、`created_at`、`balance_before`、`balance_after`），可能缺失；
  - `account.account_code`、`account.branch_code`（nullable）、`account.account_type`（`PG`/`CC`/`PP`/`CD`/`CG`）；
  - `entity.name`、`entity.document_type`（`cpf`/`cnpj`）、`entity.document`；
  - `institution.ispb`、`institution.compe`、`institution.name`。
- **没有 `end_to_end_id`、没有 `txid`、没有 Pix key**；`title`/`subtitle` 是展示文本（示例 `"John Doe"` / `"Transferência | Pix"`），不是 id。
- 来源：<https://devcenter.stone.com.br/banking-statement>、<https://devcenter.stone.com.br/apis/banking-statement/versions/6cf07218-05b9-47de-a54e-a2fcbd87ce72>（示例响应里的 `operation_id` 是 `e4c4f062-0da1-4072-a9bb-6953fc61e077`）。
- 实测：2026-12-07 无凭据请求生产/Sandbox 均返回 **401** `{"message":"Authorization has been denied for this request."}`；端点存在。
- **历史深度/保留期**：OpenAPI 与页面都没有写 `start_datetime` 的最早边界或数据保留期 → unknown。
- **谁能用**：文档写的是「conta de pagamento Stone (Conta Stone / Banking)」，只覆盖 Conta Stone（PJ）；没有 PF/Ton 使用该 API 的说明 → PF unknown。

### 4.2 旧 OpenBank Extrato（不同路径、可能仍对老合作方开放）

- `GET /api/v1/accounts/{account_id}/statement`（不是 `/v1/accounts/statement`），游标同 `limit`/`before`/`after`，过滤 `start_datetime`/`end_datetime`/`type`/`operation`；`type` 枚举更细（`internal`、`external`、`payment`、`instant_payment`、`outbound_pix_payment`、`pix_payment`、`refund_for_pix_payment`、`refund_for_outbound_pix_payment` 等）。
- 行里同样**没有 `end_to_end_id`**；`counter_party` 有 entity name/document/document_type、account、institution。
- 但旧文档的「Envio de um Pix」示例显示：`outbound_pix_payment` 行的 `operation_id` = `b5c2354c-91a0-4837-bb15-7f88fcd9d4c5`，正好等于 `GET /api/v1/pix/outbound_pix_payments/{id}` 示例里的 Pix `id`（该详情返回 `end_to_end_id`）。**这是“用 Extrato 的 operation_id 反查 e2e”的一条可用 join**，但只在旧 OpenBank 文档里有示例，现行 API 是否保持该语义未知。
- 来源：<https://github.com/stone-co/stone-api-docs/blob/master/content/pt/docs/referencia-da-api/dados-da-conta/consultar-extrato/_index.md>、<https://github.com/stone-co/stone-api-docs/blob/master/content/pt/docs/referencia-da-api/dados-da-conta/objetos-do-extrato/estrutura-de-transacoes-no-extrato/_index.md>（「Envio de um Pix」段）。

### 4.3 Open Finance Accounts（替代路径）

- Stone/Ton 是 Open Finance 的 **accounts 数据发送方**：目录里 `accounts 2.5.1`、`customers-personal 2.3.0`、`customers-business 2.3.0`、`consents 3.3.1`、`resources 3.1.0` 均为 `Active`。
- 端点（Stone 的 mTLS 主机）：`https://mtls-api.openfinance.stone.com.br/open-banking/accounts/v2/accounts/{accountId}/transactions` 和 `/transactions-current`。
- 但 Open Finance Accounts API **没有 e2e**，也**没有对手方姓名**；只有 `transactionId`、`partieCnpjCpf`、`partieCompeCode`、`type=PIX`、`creditDebitType` 等（仓库已有研究：`docs/research/open-finance-accounts-api.md` §4）。所以它只能产出 DREX 的 **unconfirmed** 行，不能替代 e2e。
- 来源：<https://data.directory.openbankingbrasil.org.br/participants>、<https://ajuda.stone.com.br/open-finance/conhecendo-o-open-finance>（Stone 帮助中心确认可分享 Conta Stone 数据）。

---

## 5. 回执（Comprovante）

### 5.1 App / Internet Banking 的分享方式

- Stone 帮助中心「Comprovantes de transações」原文：在 App 或电脑上进入 **Extrato**，选中交易；App 点 **Compartilhar**，电脑点 **Baixar comprovante**。
- **格式没有写**：没有说 PDF、图片还是纯文本；页面没有截图/样例文件。
- 来源：<https://ajuda.stone.com.br/transferencias-e-outros/comprovantes-stone>。
- 同一帮助中心另有 Pix 收/发步骤，但也没有回执格式说明：<https://ajuda.stone.com.br/pix/pix-receba-cobre>、<https://ajuda.stone.com.br/pix/pix-pagar-transferir>。
- 没找到 Stone 主动邮件发送回执的说明 → `emails_receipt = unknown`。
- 没找到 Stone 自己出具的公开回执样例：帮助中心没有；公开网页检索也没有找到（仅限本次检索范围）→ `sample_published = no`（见 Unverified）。

> 注意：`docs/research/receipt-layouts.md` 里出现的 `STONE IP S.A.` / `STONE PAGAMENTOS S.A.` 都是**别家银行回执上的收款机构字段**，不是 Stone 自己出具的回执版式；本次没有复制或冒充那条证据。

### 5.2 旧 OpenBank 的回执 API（唯一有官方文档的“Stone 生成回执”）

- `POST https://sandbox-api.openbank.stone.com.br/api/v1/exports/receipts`
- Body：`resource_type` ∈ `pix_payment`、`outbound_pix_payment`、`refund_for_pix_payment`、`refund_for_outbound_pix_payment`、`refund_reversal_for_pix_payment`；`resource_id` = UUID。
- Header：`authorization: Bearer …`、`x-stone-idempotency-key`。
- 响应：`200 OK`，`content-type: application/pdf` —— **返回 PDF 回执**（原文「Retorna o PDF do comprovante」）。
- 来源：<https://github.com/stone-co/stone-api-docs/blob/master/content/pt/docs/referencia-da-api/comprovantes/como-emitir-um-comprovante-pix/_index.md>。
- **PDF 是否有文本层、e2e 在 PDF 上叫什么标签：文档没写** → unknown。
- 另一页「Como Emitir Um Comprovante」（非 Pix）只是同一 API 的通用说明：<https://github.com/stone-co/stone-api-docs/blob/master/content/pt/docs/referencia-da-api/comprovantes/como-emitir-um-comprovante/_index.md>。

### 5.3 有 e2e 但不是回执的文件：PIX 对账 CSV

- Stone 的「Arquivo PIX」（对账文件）字段里明确有 `pix_transaction__e2e_id`，还有 `pix_transaction__payer__name`、`__document`、`__document_type`、`__ispb`、`__institution_name`、`pix_transaction__type`、`paid_amount`、`canceled_amount`、`fee_amount`、`detail__operation` 等。
- 官方样例 CSV（本次已下载，29 行数据）：<https://pub-027e93dcf57742efaa5492a7be1efe5e.r2.dev/exemplo-arquivo-conciliacao-pix-stone.csv>
- 字段表：<https://devcenter.stone.com.br/conciliacao-arquivo-pix>
- 这是**收单侧 Pix 销售**的文件（`payment_method=pix`、`merchant__document`、`terminal`），不是账户 P2P 转账的账单；但它是 Stone 官方公开的、带 e2e 与付款人信息的真实样例。

---

## 6. Open Finance

### 6.1 是否为数据发送方（transmitter）

**是。** Open Finance Brasil 公共目录（2026-12-07）中：

- `OrganisationName = STONE PAGAMENTOS S.A.`，`LegalEntityName = STONE INSTITUIÇÃO DE PAGAMENTO S.A.`，`RegistrationNumber = 16501555000157`，`RegistrationId = 16501555`，`Status = Active`。
- 授权服务器 `CustomerFriendlyName = "Stone e Ton"`，`SupportsDCR = true`，`SupportsRedirect = true`。
- 活跃的 API family：`accounts 2.5.1`、`customers-personal 2.3.0`、`customers-business 2.3.0`、`consents 3.3.1`、`resources 3.1.0`、`channels_*`、`loans 2.7.0`、`bank-fixed-incomes 1.1.0`、`payments-pix 5.0.0`、`payments-consents 5.0.0`、`payments-pix-recurring-payments 2.2.1`、`enrollments 2.3.0`。
- 来源：<https://data.directory.openbankingbrasil.org.br/participants>；Open Finance Brasil 的参与者页面也列出 `STONE PAGAMENTOS S.A.`：<https://openfinancebrasil.org.br/quem-participa/>。

### 6.2 聚合商覆盖

| 聚合商 | 是否列 Stone | 细节 | 来源 |
|---|---|---|---|
| **Pluggy** | 是 | 表中 `Stone Pagamentos`，客群 `Pessoal, Empresarial`；Accounts 🟢、Transactions 🟢、Credit Cards 🔴、Investments 🟢、Inv. Transactions 🟢 | <https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage> |
| **Klavi** | 是 | 参与者表：`197 STONE PAGAMENTOS S.A.`，`Business Type = BOTH` | <https://docs.klavi.ai/connect/participant-institutions> |
| **Openi** | 是 | 专页写「Stone tem contas **PJ e PF** entre as instituições disponíveis para conexão. Saldos e extratos chegam com o consentimento do titular」 | <https://openi.com.br/integracoes/stone> |
| **Belvo** | unknown | `belvo.com` 返回 403，`docs.belvo.com` NXDOMAIN（2026-12-07）；没有可引用的官方覆盖页 | — |
| **Celcoin** | unknown | 其「Instituições no Open Finance」页没有出现 Stone（grep 0 命中）；不能据此断言“不支持”，只记 unknown | <https://developers.celcoin.com.br/docs/copy-of-institui%C3%A7%C3%B5es-no-open-finance> |

> 对 DREX 的含义：PF（Ton）与 PJ（Conta Stone）都能走 Open Finance；但 Accounts API 没有 e2e，只能进 `unconfirmed`。三家聚合商都能把 Stone 的账户/交易数据接出来。

---

## 7. 成本与摩擦（按官方公开信息）

### 7.1 费用

Stone 的《Tabela de Tarifas e Taxas》（2026-05 版，5 页）：

- 开户：R$ 0；月度账户维护：R$ 0。
- **Pix 转账（对 PF 或 PJ）：R$ 0**。
- TED：每月 20 次免费，之后 **R$ 2,00/次**（同一页；帮助中心另写企业 20 次、个人 5 次，见下）。
- 账单「Extrato - Últimos 30 dias」：R$ 0。
- 取现（Banco24Horas）：R$ 6,50/次。
- 来源：<https://docs.stone.com.br/wp-content/uploads/2026/05/Tabela-de-Tarifas-e-Taxas.pdf>。
- 帮助中心的 TED 说明与企业/个人免费次数（20 vs 5）与费率表略有出入；以费率表为准，帮助中心口径作为旁证：<https://ajuda.stone.com.br/transferencias-e-outros/como-fazer-transferencias-na-stone>。

### 7.2 API 的准入与时间

| 通道 | 准入 | 时间/成本 | 来源 |
|---|---|---|---|
| **Conta Stone Extrato** | Basic API Key；DevCenter 说在 Dashboard Stone「Aplicações → Nova → Produção」，生产应用要过安全审查「até 24h úteis」 | API 调用费没有公开价目；24h 是页面写的审查 SLA，未在 Extrato 文档中复述 | <https://devcenter.stone.com.br/foundations-environments> |
| **TEF House API Pix** | 必须是 Stone 认证的 TEF House 合作方；签合同；提交 CSR 换证书 | 生产「em breve」；Sandbox 免费；没有公开报价/最短合同 | <https://devcenter.stone.com.br/pix-api-para-tef-houses> |
| **OpenBank（旧）** | 商业表单 → Stone 合作团队联系；**没有自助开通**；Sandbox → Homologação → Produção | 人工审核；没有公开时长/价格 | <https://github.com/stone-co/stone-api-docs/blob/master/content/pt/docs/guias/STONE-OPEN-BANKING/_index.md> |
| **Conciliação（含 PIX CSV）** | 合作表单申请凭据；「Hoje **não há um ambiente de testes**」；只能生产 | 人工开通；没有公开时长/价格 | <https://devcenter.stone.com.br/conciliacao-processo-de-integracao>、<https://devcenter.stone.com.br/conciliacao-solicitacao-de-credencial> |

- 对账 CSV：请求必须在**次日 03:00 之后**发起，文件最多 30 分钟内生成；无交易也会返回只有表头的空文件；通知 webhook 必须在 5 秒内回 200。
- 来源：<https://devcenter.stone.com.br/conciliacao-pix-solicitacao-de-arquivo>、<https://devcenter.stone.com.br/conciliacao-notificacao-via-webhook>。

### 7.3 摩擦点总结

- 面向账户持有人的 API 只有 Extrato；要 e2e，必须进入**合作方/旧 OpenBank** 或**收单对账**通道。
- 三条合作通道都是**人工开通**，没有一个是纯自助；TEF House 生产还没上线；Conciliação 没有测试环境。
- 文档质量参差：`/getting-started` 是 Lorem ipsum；`foundations-*` 与 Extrato OpenAPI 冲突；changelog 宣称的 `/v1/pix/{e2e}/refunds` 实际 404。做集成时必须以 OpenAPI + 实测为准。

---

## 8. DREX 需要做什么

### 8.1 最佳可用路径

**个人账户（Ton / Conta Ton）**

- 没有公开的 PF API；`GET /v1/accounts/statement` 的文档只覆盖 Conta Stone（PJ），没有 PF/Ton 的使用说明。
- 现实路径：**Open Finance 聚合商**（Pluggy / Klavi / Openi 都覆盖 Stone PF）拉 `accounts` + `transactions`；字段映射到 DREX 的 `unconfirmed`（`transactionId` → external ref；`partieCnpjCpf` → counterparty.document；无姓名、无 e2e）。
- e2e 只能从 **Ton/Stone App 的回执**补：Extrato → 选交易 → Compartilhar（App）/ Baixar comprovante（Web）。回执格式与 e2e 标签尚未确认，需要拿真实样例再写 parser。
- 结论：**PF 目前无法做到“全自动、带 e2e”**；Open Finance 提供全量流水，回执提供点状 e2e，二者按金额/时间/对手方匹配。

**公司账户（Conta Stone PJ / MEI）**

- 首选：`GET /v1/accounts/statement`（Basic API Key）拉全量流水，`operation` 判方向、`type` 只做筛选，`counterparty_agent` 填对手方；每行落 `unconfirmed`（因为无 e2e）。
- 补 e2e 的三条路，按可行性排序：
  1. **收单对账 PIX CSV**（若公司有 Stone 收单/Pix 销售）：`POST https://conciliation.stone.com.br/v2/merchant/{document}/conciliation-file/pix/{YYYY-MM-DD}`，文件含 `pix_transaction__e2e_id`、付款人姓名/文档/ISPB/机构；用 `document` + 日期 + 金额/时间匹配到 statement 的 `inbound_pix`/`pix_payment` 行。
  2. **旧 OpenBank API**（若公司能拿到合作方/自有账户集成）：`GET /api/v1/pix/{account_id}/pix_payments` 直接列出带 `end_to_end_id` 的所有 Pix（含发出、收到、退款），是最完整的路径；或 `GET /api/v1/pix/outbound_pix_payments/{id}` 按 id 查。
  3. **TEF House API Pix**（若公司是 TEF House 或通过 TEF House 收款）：`GET /v2/pix` + webhook，带 e2e，但只覆盖该合作方创建的 `txid` 收款，且生产未上线。
- 回执：若拿到 OpenBank 访问，`POST /api/v1/exports/receipts` 直接生成 PDF（`resource_type` + `resource_id`），可作为 e2e 的二次校验/人工补录。

### 8.2 具体工作项

1. **`bcb_pix_webhook` 适配器兼容 Stone TEF House 回调**
   - 接受 `POST {webhookUrl}/pix`；body `{"pix":[…]}`；字段 `endToEndId`、`valor`（字符串 `\d+\.\d{2}`）、`horario`、`txid?`、`infoPagador?`、`devolucoes?`。
   - 处理 `devolucoes[]` 的 `id`、`rtrId`、`valor`、`natureza`、`descricao`、`horario.{solicitacao,liquidacao}`、`status`、`motivo`；退款落 `kind=refund`、`refund_of`=原 `E…`。
   - 无签名/无 token：生产靠 mTLS（Stone 出示客户端证书），Sandbox 可 `disableMtls`；按“URL 保密 + mTLS”处理，不要假设 `X-Stone-Signature`。回调可能重复（最多 3 次），按 `endToEndId` 幂等。
   - 注意：该通道只通知 `txid` 关联的 Pix；P2P 收款不会来。

2. **写 `GET /v1/accounts/statement` 拉取器**
   - Basic `Authorization: base64(api_key:)`（密码空的编码方式是从 Conciliação 文档推断，Extrato 文档未明说，需实测确认）；生产 `https://api.stone.com.br`，Sandbox `https://sdx.api.stone.com.br`。
   - 游标 `cursor.after/before`，`limit` ≤ 100；按 `created_at_start`/`created_at_end` 增量。
   - 映射：`amount`（centavos）→ `amount_cents`；`operation=debit` → `out`，`credit` → `in`（**方向只看 operation**）；`type` 只用于筛选/标记（`inbound_pix`、`pix_payment`、`outbound_pix`、`pix_payment_pos` 都是 `kind=pix`，其中 `pix_payment_pos` 的语义文档未定义，不能拿来推方向）；`created_at` → `occurred_at`；`counterparty_agent.entity.{name,document,document_type}` + `institution.{ispb,compe,name}` + `account.*` → `counterparty`；`operation_id`/`id` 存入 `raw.external_ref`。
   - 因为无 e2e：先写 `unconfirmed`，保留 `operation_id`、`id`、金额、时间、对手方，供后续 resolver 合并。

3. **写 e2e resolver（三条后端）**
   - A. 对账 CSV：`POST https://conciliation.stone.com.br/v2/merchant/{document}/conciliation-file/pix/{date}`（Basic key 或 Bearer）；等 webhook `{"type":"pix","url":…,"document":…,"referenceDate":…}`；下载 CSV，按 `pix_transaction__e2e_id` 建索引，用 `merchant__document` + `created_at` + `paid_amount` + 付款人文档匹配 statement 行。
   - B. 旧 OpenBank：`GET /api/v1/pix/{account_id}/pix_payments?end_to_end_ids=…` 或全量游标；字段 `end_to_end_id`、`type`、`amount`、`status`、`source`/`target`、`return_id`、`outbound_pix_payment_id`；把 `type=refund_for_*` 映射为 `kind=refund`，`return_id` 作 e2e，`outbound_pix_payment_id`/原 Pix 作 `refund_of`。
   - C. TEF House：`GET /v2/pix?inicio=…&fim=…`（仅合作方凭据）→ 按 `endToEndId` 合并；只处理自己创建的 `txid`。

4. **回执解析**
   - 若用 OpenBank：`POST /api/v1/exports/receipts` 取 PDF（`application/pdf`），先 `pdftotext`；若空则 OCR（`tesseract`），`source=receipt_ocr`。
   - 若用 App 分享：先收集真实样例，确认是 PDF 还是图片，确认 e2e 标签（可能是 `ID da transação`、`EndToEndId`、`E2E` 之一；**目前 unknown，不能硬编码**）。
   - 在 `docs/research/receipt-layouts.md` 里新增 Stone 条目前，必须先拿到真实样例；不要把别家回执上的 “STONE IP S.A.” 当作 Stone 的回执。

5. **Open Finance 拉取器（PF/PJ 通用）**
   - 通过 Pluggy/Klavi/Openi 的 consent 流程取 `accounts` + `transactions`；映射 `transactionId`、`type=PIX`、`creditDebitType`、`transactionDateTime`、`partieCnpjCpf`、`partieCompeCode`、`codeISPB`。
   - 因为无 e2e、无对手方姓名，统一写 `unconfirmed`；不要伪造 `transactionId` 为 e2e。

6. **配置与运维**
   - 为 Stone 增加 config：`stone_statement_base`（生产/Sandbox）、`stone_openbank_base`、`stone_conciliation_base`、`stone_tef_base`；分别的凭据类型（Basic API key / RSA JWT / Bearer JWT / OAuth token）。
   - 为 `unconfirmed` 增加 `resolver` 后台任务，按 `operation_id`（旧 OpenBank）或金额+时间+文档（对账 CSV）回填 e2e；回填后删除/替换原 unconfirmed（按 CONTRACT 的 append-only 规则先删后写）。
   - 监控：statement 401/403、对账文件延迟（>30 min）、TEF 回调重试、OpenBank 50 次重试。

7. **文档与证据**
   - 在 `docs/CONNECTORS.md` 的 Stone 行更新：现行 Extrato 无 e2e；旧 OpenBank 有 e2e（合作方）；TEF House API Pix beta；对账 CSV 有 e2e。
   - 记录 `docs.openbank.stone.com.br` NXDOMAIN、`api.openbank.stone.com.br` 仍 401、DevCenter changelog 的 `/v1/pix/{e2e}/refunds` 404，避免后续误判。

---

## Unverified

1. **Extrato 的历史深度/保留期**：OpenAPI 与页面均未写 `start_datetime` 最早边界、数据保留多久；未做登录后实测。
2. **`GET /v1/accounts/statement` 是否对 PF/Ton 开放**：文档只写 Conta Stone；没有 PF 使用说明。
3. **Stone 自己出具的回执格式**：App「Compartilhar」/Web「Baixar comprovante」是 PDF、图片还是文本；PDF 是否有文本层；e2e 在回执上的标签；是否邮件发送回执。帮助中心无样例，公开检索也没找到 Stone 出具的回执样例（`sample_published=no` 仅代表本次检索范围，不等于证明不存在）。
4. **旧 OpenBank API 对新客户的可用性**：文档域名 NXDOMAIN、官方仓库最后更新 2023-11-10、DevCenter 不再列；主机仍返回 401，但该主机的任意 `/api/v1/*` 都返回 401，无法证明具体路由仍在线。是否还能为新公司开通、PF 能否用，均 unknown。
5. **现行 Extrato 的 `operation_id` 是否仍等于旧 OpenBank 的 outbound Pix `id`**：只有旧文档示例支持这个 join；现行 API 未声明。
6. **TEF House API Pix 的生产上线日期**：文档只写「em breve」。
7. **TEF 回调的重试间隔/退避**：只写「até 3 tentativas」，没有时间表；是否有 IP allowlist 也没有文档。
8. **TEF mTLS 证书的 CA/链**：只写「emitido pela Stone」，没有 CA 名称、有效期、轮换规则。
9. **Belvo、Celcoin 是否支持 Stone**：Belvo 站点 403/文档域 NXDOMAIN；Celcoin 的机构页未列 Stone。均不能断言支持或不支持。
10. **`GET /v2/pix` 的最大查询窗口与 Stone 的 Pix 数据保留期**：Stone 与 BCB 2.11.0-rc1 都没规定；只有 `inicio`/`fim` 必填。
11. **统一 API 的 `pix.received` webhook**：`foundations-webhooks` 只列事件名，没有 payload/签名细节；是否带 e2e 未证实（该页面本身也与其他文档冲突）。
12. **DevCenter `/v1/pix/{e2e}/refunds`**：changelog 宣称存在，实测 404，且无文档页；状态 unknown。
13. **Stone 的 API 计费**：没有公开价目；只有账户/转账费用表。
14. **Conciliação PIX CSV 是否覆盖非收单的 P2P Pix**：样例都是 `payment_method=pix` 的销售；没有文档说它覆盖账户间转账。
15. **Extrato 的 Basic 编码**：文档只说「API Key」，没写用户名是否为 key、密码是否为空；`base64(api_key:)` 是从 Conciliação 的同类写法推断，需实测确认。
16. **Extrato API Key 的创建入口**：Extrato 页面没有写；只有 DevCenter 的 Foundations 页面笼统说 Dashboard → Aplicações，未确认该入口是否适用于 Extrato。
