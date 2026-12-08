# Santander Brasil — DREX 兼容性侦察

- 调研日期：2026-12-07
- 目标机构：Santander Brasil（个人与小企业/公司账户）
- 仓库：`/home/vgpnk/Projects/pixhist/drex`（只读；本文件与 `santander.json` 是唯一产物）
- 结论置信度：**中**。官方 OpenAPI、用户指南、费率表和真实回单样本都拿到了；但门户文档是 SPA，部分线上行为（回调是否真的追加 `/pix`、生产 token 的最终路径、支付 webhook 的 payload）无法在没有 Santander 凭证的情况下实测。

## 0. 取证说明

`developer.santander.com.br` 是 Angular SPA；直接 `curl` 任何产品页都只返回约 10 KB 的壳。页面内容由门户自己的公开内容 API 提供：

- 例如 Pix 产品的 pt-BR 内容：`https://cross.api.santander.com.br/publicly_accessible_content/v2/publicly_accessible_content?id=6f5620f6-638a-450c-a39e-116006197a54`
- 需要门户前端使用的 `X-Application-Key` 与 `x-appname: POB` 请求头；这两个值直接出现在公开的 `main-JS6DNDM6.js` / `chunk-7EMZ5ONS.js` 里，不是用户凭证。

本次从该内容 API 取到了门户页面上“Technical documentation / Useful documents”里的原始文件，并用它们做字段级核对：

| 文件 | 产品 | 类型 |
|---|---|---|
| `2023_11_06_api_pix.yaml` | Pix - QR Code Generation | OpenAPI 3.0.0，`info.version: "2.0"` |
| `user_guide_api_pix_recebimento_en.pdf` | Pix - QR Code Generation | 用户指南 PDF |
| `Santander_Pix_QR_Code_Dinamico.pdf` | Pix - QR Code Generation | 产品说明 PDF |
| `vx-hub-de-pagamentos_en__3_.yaml` | Transfers by Pix / Hub de Pagamentos | OpenAPI（`management_payments_partners/v1`） |
| `collection_pagamentos_prod.json` / `..._sand.json` | Transfers by Pix | Postman collection |
| `apigee_informacoes_contas_bancarias_open_api_2_0_0_rest_2_add_field_atualizado_02-10.yaml` | Balance and statement | OpenAPI（`bank_account_information/v2`） |
| `OPEN_API_V2__2_.json` | Balance and statement | Postman collection |

产品页（可公开访问的规范入口）：

- Pix：[overview](https://developer.santander.com.br/api/visao-geral/pix-visao-geral) / [documentation](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation)
- Transfers by Pix：[overview](https://developer.santander.com.br/api/overview/transfers-pix) / [documentation](https://developer.santander.com.br/api/user-guide/transfers-pix)
- Balance and statement：[overview](https://developer.santander.com.br/api/overview/balance-and-statement) / [documentation](https://developer.santander.com.br/api/user-guide/balance-and-statement)

门户登录、证书下载和“Supporting Documents”在未登录时不可用；`santander.com.br` 主站对普通 `curl` 返回 403。这些都在下文标注为受限或未确认，而不是用记忆补全。

---

## 1. 身份与客户群

**官方登记名称 / ISPB**

- Banco Central 参与者表：`BCO SANTANDER (BRASIL) S.A.`，ISPB **90400888**。([participants.json](https://github.com/VeigaPunk/drex/blob/main/server/data/participants.json))
- Santander 自己的 Saldo e Extrato 文档用银行 CNPJ **90400888000142** 作为 `bank_id`（Santander 自身账户）；这与 ISPB 90400888 的前 8 位一致。([Balance and statement 文档](https://developer.santander.com.br/api/user-guide/balance-and-statement))
- 真实回单的付款方机构栏也打印 `BCO SANTANDER (BRASIL) S.A.`。(回单样本: third-party upload (URL withheld))

没有发现第二个面向普通账户持有人的 Santander 银行 ISPB。`Santander Cartões`、`Santander Corretora` 是 Open Finance 里单独的参与品牌，但不是持有 Pix 账户的银行实体；不要把它们的品牌名当作第二个 ISPB。([Open Finance 参与者列表](https://openfinancebrasil.org.br/quem-participa/))

**客户群**

- **个人（PF）**：有。Santander 的个人 App/博客描述个人 Pix 回单、App 内“Comprovantes”与个人 Pix 页面。([个人回单指南](https://www.santander.com.br/blog/para-voce/comprovantes-de-pagamento/)、[Pix 个人页](https://www.santander.com.br/pagamentos/pix/))
- **公司（PJ）**：有。开发者门户的生产环境要求 PJ 登录；Pix 接收、Transfers by Pix、Saldo e Extrato 都是 PJ 产品。([Pix onboarding](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation)、[Balance and statement](https://developer.santander.com.br/api/overview/balance-and-statement))
- Open Finance 官方参与者表同时列出 `Banco Santander Pessoa Física` 与 `Banco Santander Pessoa Jurídica`（另有 `Santander Cartões` 两个品牌）。([Open Finance 参与者列表](https://openfinancebrasil.org.br/quem-participa/))

因此 `segments.personal=true`、`segments.company=true`；但“有账户”不等于“有 API”：下文会看到，Pix API 与流水 API 都只对 PJ。

---

## 2. Banco Central API Pix（接收侧）

### 2.1 是否提供、对谁

**提供，且只对 Santander 的 PJ 客户（CNPJ）开放生产接入。**

- 产品页：动态 QR Code、按列表/按日查询已收 Pix、退款、Call-back (webhook)。([Pix 产品页](https://developer.santander.com.br/api/visao-geral/pix-visao-geral))
- 用户指南的 Onboarding 明确：homologação “disponível apenas à correntistas Santander”；生产环境 “disponível apenas à correntistas Santander”，且 “As credenciais de produção e a chave Pix ... devem estar vinculadas ao mesmo CNPJ.”([Pix onboarding](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))
- 生产密钥与 Pix key 必须属于同一 CNPJ；测试环境的 key 由 Santander 预先指定，向客户的 “Gerente Cash” 申请。([Pix webhook 指南](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))
- 文档没有写 PF 可以用 CPF 接入；所有生产步骤都写 “empresa / Internet Banking PJ / mesmo CNPJ”。因此按 **company** 记。
- **MEI 是否可选**：文档没有像 Saldo e Extrato 那样明确排除 MEI；MEI 有 CNPJ，但是否能作为 “empresa” 接入未确认。见 Unverified。

### 2.2 客户如何拿到凭证

**Homologação（测试）**

1. 客户先有 Santander PJ 账户，并在 Internet Banking PJ 创建 Pix key。
2. 向客户的 **Gerente Cash / cash management** 表达接入意愿；由 Santander 内部完成企业 credenciamento。
3. 客户提交数字证书（公钥部分），并提供一个接收凭证的电子邮箱。
4. Santander 通过邮件返回 endpoints、测试 Pix key、`Client_ID` 与 `Client_Secret`。
5. 可选；不测试也可以直接走生产，但官方建议先测试。([Pix onboarding](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))

**Produção**

1. 有效的 Santander PJ 账户。
2. 数字证书（可与 homologação 同一个；官方建议不同环境用不同证书）。
3. 在 Developer Portal 用 PJ 账户（Master 或有权限的 Secondary）登录，创建 application，上传证书公钥，生成生产 `Client_ID` / `Client_Secret`。
4. 一个在 Santander 激活的 Pix key，且与生产凭证同一 CNPJ。
5. 用凭证换 OAuth token 后调用 `/api/v1/...`。([Pix onboarding](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))

门户本身可自助注册/登录；但 Pix 接收的 homologação 不是纯自助：要经过 Gerente Cash。生产凭证在门户生成，但产品启用仍取决于账户/合同与证书。([Pix onboarding](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))

### 2.3 OAuth、scope、证书、沙箱

**OAuth 2.0**

- 指南给的 token 端点：`POST https://trust-pix.santander.com.br/oauth/token?grant_type=client_credentials`，body `client_id=...&client_secret=...`，`Content-Type: application/x-www-form-urlencoded`；响应含 `access_token`、`expires_in`（示例 `3599`）、`scopes`。([Pix onboarding](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))
- 门户认证博客给的是通用写法：`POST https://{host_santander}/auth/oauth/v2/token`，`grant_type=client_credentials`，`--cert certificate.pem`，示例 `expires_in: 900`。([认证博客](https://developer.santander.com.br/blog/authentication-and-authorization-in-the-developer-portal))
- Pix OpenAPI 的 `securitySchemes.OAuth2.flows.clientCredentials.tokenUrl` 又写成 `/api/v1/oauth`。([Pix OpenAPI](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))
- 三个写法不完全一致；生产应以门户为该应用生成的 token URL 为准。此处按文档原样记录，见 Unverified。

**Scopes（Pix OpenAPI 声明）**

`cob.write`、`cob.read`、`cobv.write`、`cobv.read`、`lotecobv.write`、`lotecobv.read`、`pix.write`、`pix.read`、`webhook.read`、`webhook.write`、`payloadlocation.write`、`payloadlocation.read`。([Pix OpenAPI](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))

**mTLS / 证书**

- 必须 mTLS；Access Token 绑定证书 fingerprint，token 短期（mTLS 页写 15 分钟）。([mTLS 文档](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation)、[认证博客](https://developer.santander.com.br/blog/authentication-and-authorization-in-the-developer-portal))
- 证书由客户自行向 CA 申请，Santander 不签发、也不与 CA 有合作关系。([Certificado Digital 文档](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))
- 格式：`.PEM`、`.CER` 或 `.CRT`，从 PFX 的私钥部分导出；只上传公钥，不上传 PFX 或私钥。
- 类型：**A1（ICP-Brasil）**；不接受自签名证书，也不接受普通 SSL 域名证书。
- 链：必须包含 root、intermediate、leaf 的完整链。
- 长度：2048 bits。
- 有效期：至少 30 天（Pix 指南）；Saldo e Extrato 指南写“建议至少 90 天”，两者不一致，生产以门户校验为准。
- Key Usage：`Digital signature` 或 `Key agreement`；Extended Key Usage 必须含 `TLS Web Client Authentication (1.3.6.1.5.5.7.3.2)`。
- 建议生产与 homologação 使用不同证书。([Certificado Digital 文档](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))

**Sandbox**

- 有。门户首页的接入步骤写 “Choose between the sandbox test environment or production”。([Pix 产品页](https://developer.santander.com.br/api/visao-geral/pix-visao-geral))
- OpenAPI 的 sandbox server：`https://pix.santander.com.br/api/v1/sandbox/`；生产 server：`https://trust-pix.santander.com.br/`。([Pix OpenAPI](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))
- 指南则把 homologação 写成 `https://trust-pix-h.santander.com.br/api/v1/...`，并在 onboarding 里说测试 key 由 Santander 指定。([Pix onboarding](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))
- 门户 sandbox 可自助创建 application 和拿凭证；Pix 接收的 homologação 仍要 Gerente Cash 参与。([Testes e integrações](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))

### 2.4 端点（接收侧）

以指南的生产 URL 为准（`/api/v1` 前缀）：

| 操作 | 方法与路径 | 说明 |
|---|---|---|
| 创建/更新立即收款 | `PUT /api/v1/cob/{txid}` | 动态 QR；body 含 `calendario.expiracao`、`valor.original`、`chave`、可选 `devedor`、`solicitacaoPagador`、`infoAdicionais` |
| 创建/更新到期收款 | `PUT /api/v1/cobv/{txid}` | 同上，带 `calendario.dataDeVencimento` 等 |
| 查询已收 Pix（BCB 标准） | `GET /api/v1/pix` | `inicio`、`fim`、`txid`、`cpf`、`cnpj`、分页 |
| 查询已收 Pix（Santander 格式） | `GET /payment-order/v1/pixrecebidos` | 同上，但每行多 `pagador.nome` + `pagador.cpf/cnpj` |
| 退款 | `PUT /api/v1/pix/{e2eid}/devolucao/{id}` | 90 天内；可多次部分退款 |
| 配置 webhook | `PUT /api/v1/webhook/{chave}` | body `{"webhookUrl":"https://..."}` |
| 查询单 key webhook | `GET /api/v1/webhook/{chave}` | 返回 `chave`、`webhookUrl`、`criacao` |
| 删除 webhook | `DELETE /api/v1/webhook/{chave}` | 204 |
| 按时间段列 webhook | `GET /api/v1/webhook?inicio=...&fim=...` | 分页 |

来源：Pix 用户指南的 Cobrança、Consulta、Devolução、Webhook 页，以及 Pix OpenAPI。([Pix 文档](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))

**注意路径不一致**：OpenAPI 的 `paths` 是 `/cob/{txid}`、`/pix`、`/webhook/{chave}`，server 是根域名；指南的实际 URL 是 `/api/v1/...`。`/pixrecebidos` 在指南里是 `/payment-order/v1/pixrecebidos`，不在 `/api/v1` 下。这三套写法必须按产品实际部署前缀处理，不能假定一个 base path 通吃所有端点。([Pix OpenAPI](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation)、[Pix 列表文档](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))

### 2.5 Webhook 注册与认证

**注册**

- `PUT https://trust-pix.santander.com.br/api/v1/webhook/{chave}`，body `{"webhookUrl": "https://golden-unicorn-12.webhook.cool"}`；返回 `chave`、`webhookUrl`、`criacao`。([Webhook 指南](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))
- 一个 Pix key 只能有一个 URL；一个 URL 可以服务多个 key。([Webhook 指南](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))
- 注册时 Santander 会对该 URL 发一次校验请求：URL 必须 **允许 GET**、必须被 **Cisco Talos** 归类、且必须“接受任何调用（忽略我们发送的 headers）”。不合格则注册失败。([Webhook 指南](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))
- 生产 key 必须是客户自己在 Santander App/Internet Banking 创建的活跃 key；homologação 的 key 由 Santander 提供。([Webhook 指南](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))

**认证**

- **mTLS，且证书是 Santander 自己的，不是客户的。** 指南原文：Santander “usa assinatura de certificado próprio e não vai usar em nenhuma hipótese, certificado emitido pelo próprio cliente recebedor”。([Notificações 文档](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))
- 客户必须在接收端启用 mTLS，安装 Santander 的证书（从 Developer Portal 的 “Help → Supporting Documents” 下载），并随证书轮换更新。([Notificações 文档](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))
- **没有 IP allowlist**：Santander 明确 “não vai fixar endereço IP de cliente” 且 “não vai fornecer endereço IP para o cliente configurar”；官方建议用证书而不是固定 IP。([Notificações 文档](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation)、[Webhook 证书公告](https://developer.santander.com.br/blog/generation-qrcode-webhook))
- **没有客户级 header token / APP-Key / HMAC**：Santander 明确不会按客户设置 header，也不会获取客户的 client-id/secret。([Notificações 文档](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))
- 证书链在 **2026-01-28（homologação）** 和 **2026-02-11（produção）** 更新；客户要在校验服务器里放完整链（Leaf、Intermediate、Root），并在过渡期同时保留新旧证书。([Webhook 证书公告](https://developer.santander.com.br/blog/generation-qrcode-webhook))
- 证书 bundle 主机：homologação `bundle-pixh.api.webhook.santander.com.br`，生产 `bundle-pix.api.webhook.santander.com.br`。本次 DNS 查询这两个名字均 **无法解析**（`curl: (6) Could not resolve host`，2026-12-07）；官方说证书要从门户登录后的 Supporting Documents 下载。([Webhook 证书公告](https://developer.santander.com.br/blog/generation-qrcode-webhook))
- 具体根 CA 名称未在公开文档中给出；不要从“Santander 用某 CA”的记忆推断。见 Unverified。

**重试**

- 原文自相矛盾但可操作地读为：先尝试一次；失败后再做 **3 次顺序重试**；仍失败就停止，不保证再次通知。原文：“Não há retentativa de envio: o serviço do Santander tenta entregar a notificação. Se não conseguir, faz mais 3 tentativas sequenciais.”([Notificações 文档](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))
- 通知只发一次；如果客户系统丢了这条消息，要自己去查 QR Code 当前状态。([Notificações 文档](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))
- 客户响应超过 1 秒被视为可能影响 Santander 通知队列。([Notificações 文档](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))

### 2.6 回调 body：与 BCB 标准的差异

**JSON body 本身没有发现字段重命名、额外 envelope 或缺失必需字段。** 官方示例：

```json
{
  "pix": [
    {
      "endToEndId": "E9040088820260618184300044784048",
      "txid": "1HKIMNOBC9040088820260618154203001",
      "valor": "5.00",
      "horario": "2026-06-18T15:43:14Z",
      "infoPagador": "Cobrança imediata criada em 18/06/2026 às 15:25:13."
    }
  ]
}
```

退款通知：

```json
{
  "pix": [
    {
      "endToEndId": "E9040088820250521172500024102236",
      "txid": "PCMNR68BEC928B7D7B106604D18880E18B",
      "valor": "1.10",
      "horario": "2025-05-21T14:25:16.5Z",
      "infoPagador": "Cobrança imediata criada em 21/05/2025 às 14:25:13.",
      "devolucoes": [
        {
          "rtrId": "D9040088820250521172500024104270",
          "id": "PCM2E50AE085811A495F0B93761B6",
          "valor": "0.01",
          "horario": {
            "solicitacao": "2025-05-21T14:25:17.41Z",
            "liquidacao": "2025-05-21T14:25:17.41Z"
          },
          "status": "DEVOLVIDO",
          "motivo": "Return of funds requested by end customer"
        }
      ]
    }
  ]
}
```

来源：[Notificações 文档](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation)。

**真正需要适配的差异**

1. **回调路径后缀**：OpenAPI 的 callback key 是 `{$request.body#/webhookUrl}/pix`，即 Santander 会向注册的 `webhookUrl` 追加 `/pix` 再 POST。指南只写“POST 到注册 URL”，没有解释这个后缀。DREX 必须同时接受“注册 URL”与“注册 URL + `/pix`”，或注册一个能让 `+/pix` 落到同一 handler 的 base URL。([Pix OpenAPI](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))
2. **通知覆盖范围**：只有带 `txid` 的 API 动态 QR / 带 txid 的静态 QR 会通知；**按 key、agency/account 发起的普通转账不会触发 webhook**。这比 BCB 的“收到 Pix 就通知”窄，接收侧不能只靠 webhook。([Notificações 文档](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))
3. **退款是两条通知**：请求时一条，处理完成时一条（`DEVOLVIDO` / `NÃO REALIZADO`）。([Notificações 文档](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))
4. **没有 `chave` 字段**：body 里不返回 key；要用注册时的 key 或 `txid`/`e2e` 关联。BCB 标准里 `chave` 本来就是可选，所以不算重命名，但 DREX 不能依赖它。([Pix OpenAPI](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))
5. **时间小数位**：示例出现 `2025-05-21T14:25:16.5Z`（1 位小数），解析器不要假定固定 3 位毫秒。([Notificações 文档](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))

### 2.7 有没有 `GET /pix` 轮询？窗口与保留期

**有，两个列表端点。**

**A. BCB 标准列表：`GET /api/v1/pix`**

- 必填 `inicio`、`fim`；可选 `txid`、`cpf`、`cnpj`、`paginacao.paginaAtual`、`paginacao.itensPorPagina`。([Pix 列表文档](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation)、[Pix OpenAPI](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))
- 返回 `parametros`（含 `inicio`、`fim`、`paginacao`）和 `pix[]`；每行 `endToEndId`、`txid`、`valor`、`horario`（有的示例还带 `infoPagador`、`devolucoes`）。([Pix OpenAPI](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))
- **窗口只有一天**：指南原文 “atualmente a API não consulta um período de datas, portanto deve-se informar a mesma data como parâmetro inicial e final, mesmo que informando horários distintos”。所以 `inicio` 与 `fim` 必须是同一天；不能一次拉一个月。([Pix 列表文档](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))
- 列表覆盖：动态 QR（立即/到期）、静态 QR、按 DICT key 的转账、按 agency/account 的转账、收到的退款、Pix Automático，只要是“你是 recebedor”。([Pix 列表文档](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))
- **历史保留期**：文档只描述“查询日当天的清算”，没有给出可回溯天数；超过当天是否还能查，未确认。见 Unverified。

**B. Santander 格式：`GET /payment-order/v1/pixrecebidos`**

- 同样要求 `inicio` 与 `fim` 同一天；返回 `pix[]`，每行比标准列表多 `pagador.nome` 和 `pagador.cpf`（PJ 时是 `cnpj`）。([Pix 列表文档](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))
- 这是 DREX 做“对手方姓名”最有价值的接收侧字段；标准 `GET /pix` 没有姓名。
- 它的覆盖范围与标准列表相同，也包含通过 key/agency-account 进来的 Pix，因此可以补 webhook 不通知的那部分。
- 该端点不在 `/api/v1` 下，实际是 `/payment-order/v1/pixrecebidos`。([Pix 列表文档](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))

**建议**：webhook 做主通道；每天至少轮询一次当天 `GET /pix` 或 `/pixrecebidos` 做对账/补漏；不要假设 webhook 覆盖所有收款。

---

## 3. 账户持有人发出的 Pix

**有 API，但只覆盖通过 Santander “Transfers by Pix / Hub de Pagamentos” API 发起的付款，且只对 PJ。**

### 3.1 产品与端点

- 产品页：Transfers by Pix，按 DICT key（CPF/CNPJ、手机、邮箱、EVP）、agency/account 或 QR Code 发起。([Transfers 产品页](https://developer.santander.com.br/api/overview/transfers-pix))
- 端点（生产）：`https://trust-open.api.santander.com.br/management_payments_partners/v1/workspaces/{workspace_id}/pix_payments`
  - `POST` 发起
  - `PATCH /{pix_payment_id}` 用 `status: AUTHORIZED` 确认/生效
  - `GET /{pix_payment_id}` 查单笔
  - `GET` 列表（分页、日期、状态）
- 来源：[POST 文档](https://developer.santander.com.br/api/user-guide/transfers-pix)、[PATCH 文档](https://developer.santander.com.br/api/user-guide/transfers-pix)、[GET 文档](https://developer.santander.com.br/api/user-guide/transfers-pix)。

### 3.2 字段：E2E 在哪里

响应对象 `transaction` 含：

- `value`：金额
- `code`：银行认证码
- `date`：RFC 3339 / ISO 8601
- **`endToEnd`**：E2E，32 字符，以 `E` 开头

顶层还有 `id`（API 支付 id，UUID）、`workspaceId`、`status`、`debitAccount`、`payer`、`beneficiary`、`paymentValue`、`remittanceInformation`、`tags`。([POST 文档](https://developer.santander.com.br/api/user-guide/transfers-pix))

`beneficiary` 字段：`name`、`documentType`（CPF/CNPJ）、`documentNumber`、`bankCode`、`ispb`、`branch`、`number`、`type`（`CONTA_CORRENTE` / `CONTA_POUPANCA` / `CONTA_PAGAMENTO`）。([POST 文档](https://developer.santander.com.br/api/user-guide/transfers-pix))

### 3.3 能不能列历史发送？

**能，但仅限该 workspace / API 发起的支付。**

- `GET .../pix_payments` 支持 `initialDate`、`finalDate`（`YYYY-MM-DD`）、`status`、`_limit`、`_offset`、`_sort`；返回 `_content[]`，每个元素与 POST/PATCH 的 response 同 schema，含 `transaction.endToEnd`。([GET 文档](https://developer.santander.com.br/api/user-guide/transfers-pix))
- `_limit` 最大 100 条/页。([GET 文档](https://developer.santander.com.br/api/user-guide/transfers-pix))
- 文档没有给出最大日期跨度或保留期；见 Unverified。
- 它不是“账户全部已发 Pix”的流水：在 App/Internet Banking 里手工发起的 Pix 不会出现在这个列表里。([Transfers 产品页](https://developer.santander.com.br/api/overview/transfers-pix))

### 3.4 发送侧 webhook

- Workspace 有 `webhookURL` 和 `pixPaymentsActive` 开关；支付在 `PATCH` 返回 `PENDING_CONFIRMATION` 时，后续通过 webhook 通知 `PAYED` 或 `REJECTED`。([Webhook 文档](https://developer.santander.com.br/api/user-guide/transfers-pix))
- 配置在 workspace 上，不需要额外开发；但官方公开页没有给出回调 JSON 的字段清单，也没有说是否带 `endToEnd`。([Webhook 文档](https://developer.santander.com.br/api/user-guide/transfers-pix))
- 因此 DREX 对发送侧应“webhook 触发后回查 GET 单笔/列表”，不要假设 webhook 里一定有 `transaction.endToEnd`。见 Unverified。

---

## 4. 流水（Extrato）API

### 4.1 是否有、对谁

**有，产品名 “Balance and statement / Saldo e Extrato PJ”。只对 PJ，且明确排除 MEI。**

- “A API de Saldo e Extrato PJ permite que clientes pessoa jurídica Santander consultem ... contas correntes Santander e contas de outras instituições ... Open Finance.”([Visão Geral](https://developer.santander.com.br/api/user-guide/balance-and-statement))
- 目标客户：“Clientes PJ de qualquer segmento, **exceto MEI**, correntistas Santander”。([Onboarding](https://developer.santander.com.br/api/user-guide/balance-and-statement))
- 个人 PF 没有这个 API。([Balance and statement 产品页](https://developer.santander.com.br/api/overview/balance-and-statement))

### 4.2 端点与参数

- 基础 host：`https://trust-open.api.santander.com.br/bank_account_information/v2`
- 列表：`GET /banks/{bank_id}/accounts`
- 余额：`GET /banks/{bank_id}/balances/{balance_id}`
- 流水：`GET /banks/{bank_id}/statements`
  - `bank_id`：Santander 用 CNPJ `90400888000142`（或 COMPE `033`）；其他机构用其 CNPJ
  - Santander 账户：`account_number`（12 位）+ `branch_code`（4 位）
  - 其他机构：`account_id`（来自 Open Finance 账户列表）
  - `dateInitial` / `dateFinal`：`yyyy-MM-dd`
  - `_limit`：1–50；`_offset`：≥1
- 来源：[Consulta de Extrato](https://developer.santander.com.br/api/user-guide/balance-and-statement)、[Listagem de Contas](https://developer.santander.com.br/api/user-guide/balance-and-statement)、[Postman collection](https://developer.santander.com.br/api/user-guide/balance-and-statement)。

### 4.3 历史深度

- “Período da consulta: solicitações de 90 em 90 dias até 1 ano de histórico.”([Consulta de Extrato](https://developer.santander.com.br/api/user-guide/balance-and-statement))
- 即一次最多 90 天，最多回溯 1 年；需要分段拉取。

### 4.4 字段：有没有 E2E、对手方

每行 `_content[]` 的字段（官方列表）：

- `transactionId`：机构交易 id；官方示例是 hash，不是 E2E 格式
- `completedAuthorisedPaymentType`
- `creditDebitType`：`CREDITO` / `DEBITO`
- `transactionName`：交易描述（自由文本）
- `type`：例如 `PIX`
- `amount`：**带符号的 number**（示例 `-0.1`）
- `transactionCurrency`
- `transactionDate`：示例 `2022-08-12`，**只有日期，没有时间**
- `partieCnpjCpf`、`partiePersonType`、`partieCompeCode`、`partieBranchCode`、`partieNumber`、`partieCheckDigit`
- `historicComplement`：示例 `TXID_HISTORIC_COMPLEM_123`；名字暗示可能放 txid，但官方没有说它是 E2E

来源：[Consulta de Extrato](https://developer.santander.com.br/api/user-guide/balance-and-statement)、字段 schema 见同一产品的 OpenAPI `apigee_informacoes_contas_bancarias_open_api_2_0_0_rest_2_add_field_atualizado_02-10.yaml`。

**结论**

- `carries_e2e = no`：整个 schema 没有 `endToEndId`；`transactionId` 不是 E2E 的保证，`historicComplement` 也不是。
- `carries_counterparty = yes`：有对手方 CPF/CNPJ、COMPE、agency/account；**没有对手方姓名**。
- 只能做金额/日期/描述对账，不能作为 DREX 的 E2E 主键来源。

---

## 5. 回单（Comprovante）

### 5.1 App / Internet Banking 如何提供

- 个人 App：首页 “Saldo disponível” 下方轮播 → **Comprovantes** → 选 **Pix** → 选日期 → 打开交易 → **Compartilhar**；可保存或分享到其他 App/邮件。([个人回单指南](https://www.santander.com.br/blog/para-voce/comprovantes-de-pagamento/))
- PJ：App 或 Internet Banking PJ 都能进 Comprovantes；官方 PJ 文章同样写“Compartilhar / 保存 / 以你偏好的格式分享”。([PJ 回单指南](https://www.santander.com.br/blog/seus-negocios/extrato-pix-conta-pj/))
- 回单在 App 里按类型和期间保留；官方没有给出可回溯的固定年限。([个人回单指南](https://www.santander.com.br/blog/para-voce/comprovantes-de-pagamento/))

### 5.2 真实样本与载体

已取得一份公开的真实 Santander Pix 回单 PDF：

- URL：third-party upload (URL withheld)
- 2 页，PDF 1.5，**有文本层**（`pdftotext -layout` 可直接抽出字段）
- 这是个人账户发出的 Pix（付款方机构 `BCO SANTANDER (BRASIL) S.A.`，收款方机构 `CAIXA ECONOMICA FEDERAL`）
- 关键文本：

```
Comprovante do Pix
09/07/2024 - 17:04:10
Valor pago
R$ 5,00
Forma de pagamento
Ag 0000 Cc 0000000-0
...
CNPJ
00.***.***/0001-0*
...
ID/Transação
E90400888202407092003xxxxxxxxxxx
...
Código de autenticação
00D0D0FA0BEE00F00000000
```

（来源：回单样本: third-party upload (URL withheld)）

### 5.3 E2E 标签与解析陷阱

- 标签：**`ID/Transação`**（带斜杠，不是 “ID da transação”）。
- 值在下一行，`E` + 8 位 ISPB + 日期/流水，共 32 字符；样本 `E90400888202407092003xxxxxxxxxxx`。
- 同页有 **`Código de autenticação`**（样本 `00D0D0FA0BEE00F00000000`），是认证 hash，不是 E2E；解析器必须忽略它。
- 日期格式：`dd/mm/yyyy - HH:MM:SS`（样本 `09/07/2024 - 17:04:10`）。
- 金额格式：`R$ 5,00`（逗号小数，千位点）。
- 文档掩码：付款方 CPF `***.000.000-**`；收款方 CNPJ `00.***.***/0001-0*`（保留前后段）。
- 机构名：`BCO SANTANDER (BRASIL) S.A.`、`CAIXA ECONOMICA FEDERAL`。

### 5.4 分享格式、邮件

- **PDF（文本层）**：已确认（样本）。
- App 的“Compartilhar”可以保存或发到其他 App/邮件；官方没有说明分享出去的是 PDF、图片还是纯文本。([个人回单指南](https://www.santander.com.br/blog/para-voce/comprovantes-de-pagamento/))
- **图片**：没有官方证据；不要假定。
- **纯文本**：App 屏幕上是文本，但没有“分享为纯文本”的官方说明。
- **Santander 是否自动把回单发到客户邮箱**：官方文档只描述用户手动“Compartilhar”到邮件；没有自动发送回单的选项。按“未确认”处理，不写 no。见 Unverified。

### 5.5 是否有公开的真实版式

- 有：上面的 SENAC 托管 PDF 是真实 Santander 回单，可直接作为版式样本。
- 它不是 Santander 官方帮助中心发布的模板，但确实是公开可下载的真实样本。`sample_published = yes`。(回单样本: third-party upload (URL withheld))

---

## 6. Open Finance

**Santander 是 Open Finance 参与机构，且对账户数据是数据提供方（transmitter）。**

- Open Finance Brasil 官方参与者表列出 `Banco Santander Pessoa Física` 与 `Banco Santander Pessoa Jurídica`（以及 `Santander Cartões` 的 PF/PJ 品牌）。([Open Finance 参与者](https://openfinancebrasil.org.br/quem-participa/))
- 四个主流聚合器的开发者文档都把 Santander 列为可用机构：
  - **Pluggy**：`Santander`，OF Context `Pessoal, Empresarial`，Accounts / Transactions / Credit Cards / Investments / Inv. Transactions 全部 🟢；另有 `Santander Cartões`、`Santander Corretora`。([Pluggy coverage](https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage))
  - **Klavi**：`033 Banco Santander Pessoa Física NATURAL` 与 `2033 Banco Santander Pessoa Jurídica LEGAL`；另有 `3033/4033 Santander Cartões`。([Klavi participant institutions](https://docs.klavi.ai/connect/participant-institutions))
  - **Belvo**：`Santander`，connector `ofsantander_br_retail`，Accounts / Incomes / Owners / Recurring Expenses / Risk Insights / Transactions 均为 🟢。([Belvo institutions](https://developers.belvo.com/pt-br/products/aggregation_brazil/aggregation-brazil-institutions))
  - **Openi**：Santander 页面明确 “Santander tem contas PJ e PF entre as instituições disponíveis para conexão. Saldos e extratos chegam com o consentimento do titular”。([Openi Santander](https://openi.com.br/integracoes/santander))
- **Celcoin / Lina**：本次没有从一手文档确认 Santander 在它们的机构列表中；Celcoin 文档返回 429 反爬页。不要写入 `aggregators`，见 Unverified。
- Open Finance 的 Accounts API 本身没有 `endToEndId`；只能给 `transactionId`。这与仓库已有调研一致，也意味着聚合器不能作为 E2E 主键来源。([Open Finance Accounts API 调研](https://github.com/VeigaPunk/drex/blob/main/docs/research/open-finance-accounts-api.md))

**对 DREX 的含义**：个人账户没有官方 API，但可以通过 Open Finance 聚合器拿到 Santander 的账户/流水；这些行没有 E2E，只能做对账和对手方 enrichment，E2E 仍要来自回单（或未来的银行 API）。

---

## 7. 费用与摩擦

### 7.1 门户与 API 价格

- **开发者门户和文档免费**：FAQ 原文 “No, access to the portal and its documentation is free for any user.”（该答案在页面 bundle 中；[FAQ](https://developer.santander.com.br/faq)）
- **API 使用价格没有公开**：门户产品页/文档没有价目表；实际合同、最低消费、是否按调用计费未公开。见 Unverified。
- 接入本身有合同/关系门槛：Pix 接收的 homologação 要 Gerente Cash 发起 credenciamento；生产要 PJ 账户、证书、门户 application、同一 CNPJ 的活跃 Pix key。([Pix onboarding](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))

### 7.2 Pix 交易费率（PJ，官方费率表）

官方《Tabela de Serviços PJ》自 **2026-09-01** 生效：

| 项目 | 费率 |
|---|---|
| Pix 发送（key 或银行数据） | **1.40%**，最低 **R$ 1.75**，最高 **R$ 9.90** / 笔 |
| 动态 QR（QR Code Avançado）收款 | **R$ 6.54** / 笔 |
| 静态 QR（QR Code Simples）收款 | **1.3%**，最高 **R$ 150.00** / 笔 |
| QR via Checkout | **1.4%**，最低 **R$ 0.95** / 笔 |
| QR via Getnet | **1.4%**，最低 **R$ 0.95** / 笔 |
| Pix Automático（清算/重试/生成/预约等） | **R$ 4.50** / 事件 |

来源：[Tabela de Serviços PJ 2026-09-01](https://cms.santander.com.br/sites/WPS/documentos/url-arq-pacotes-servicos-santander-pj-download-item1/26-09-01_184359_tabela-de-servicos-01-09-2026-1.pdf)。

同一张表还有 “Tarifa API PIX / Tarifa PIX outra Instituição API PAGFOR” 与 “mesma Instituição” 各 **R$ 10.00 / evento** 的行，但表头属于 “Pagamentos PIX / API PAGFOR”，无法确认它是否就是开发者 API 的调用费；不要把它当作 API 价格。([同一费率表](https://cms.santander.com.br/sites/WPS/documentos/url-arq-pacotes-servicos-santander-pj-download-item1/26-09-01_184359_tabela-de-servicos-01-09-2026-1.pdf))

**个人 Pix**：Santander 个人 Pix 页面写 “Transferência sem taxa”。([Pix 个人页](https://www.santander.com.br/pagamentos/pix/))

### 7.3 证书与持续成本

- A1 ICP-Brasil 证书由客户向 CA 购买，Santander 不签发；生产/homologação 建议分开。
- 证书最短 30 天有效（Pix 指南）/ 建议 90 天（Saldo e Extrato 指南），需要持续轮换。
- Webhook 侧的 Santander 证书链也会轮换（2026-01-28 / 2026-02-11 已发生一次）。([Webhook 证书公告](https://developer.santander.com.br/blog/generation-qrcode-webhook))
- 这些是 DREX 接入后的持续运维成本，不只是首次接入成本。

### 7.4 手工审批与时间

- **有手工/关系型审批**：Pix 接收的 homologação 由 Gerente Cash 发起；生产凭证虽然可在门户生成，但产品启用依赖账户/合同/证书。
- **生产凭证时间**：官方没有给 SLA/天数；未确认。
- **最低合同/最低消费**：官方没有公开；未确认。

---

## 8. DREX 需要做什么

### 8.1 今天可用的最佳路径

**个人账户（PF）**

1. **回单是唯一稳定、带 E2E 的官方来源**：让用户从 Santander App 的 “Comprovantes → Pix → Compartilhar” 分享 PDF；DREX 解析 `ID/Transação`。
2. **Open Finance 聚合器**（Pluggy / Belvo / Klavi / Openi）拿账户和流水，做对手方/金额/日期 enrichment 和对账；但 `transactionId` 不是 E2E，不能当主键。
3. 没有 Santander 官方的 PF Pix API 或 PF webhook；不要承诺。

**公司账户（PJ）**

1. **收款**：API Pix QR Code + `PUT /api/v1/webhook/{chave}`；解析标准 `pix[]`；每天用 `GET /api/v1/pix` 和 `/payment-order/v1/pixrecebidos` 补漏/拿付款人姓名。
2. **付款**：Transfers by Pix 的 `pix_payments` POST/PATCH/GET/list；列表能拿 `transaction.endToEnd`，但只覆盖 API 发起的付款。
3. **流水**：Saldo e Extrato PJ 的 `statements`，90 天窗口、最多 1 年；没有 E2E，只做对账。
4. **非 API 发出的 Pix**：仍然只能靠回单（App/IBPJ 分享 PDF）。

### 8.2 具体工作项

1. **Webhook 路由**：接受 `POST <registered-webhook-url>/pix`（OpenAPI callback 后缀），同时兼容直接 POST 到注册 URL；body 按 `{"pix":[...]}` 解析。([Pix OpenAPI](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))
2. **Webhook mTLS**：在反向代理/ingest 前置校验 Santander 的客户端证书链；把 `bundle-pix.api.webhook.santander.com.br`（生产）/ `bundle-pixh...`（homolog）的完整链加入 trust store；不要做 IP allowlist 或自定义 header token。([Webhook 证书公告](https://developer.santander.com.br/blog/generation-qrcode-webhook)、[Notificações](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))
3. **Webhook 字段映射**：`endToEndId → e2e_id`、`txid → txid`、`valor → amount_cents`（字符串两位小数）、`horario → occurred_at`、`infoPagador → description`、`devolucoes[].rtrId/id/valor/horario/status/motivo → refund_of/kind/amount/occurred_at`；按 `e2e_id` 幂等。([Notificações](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))
4. **Webhook 注册脚本**：对每个 Pix key 调 `PUT /api/v1/webhook/{chave}`；注册 URL 必须支持 GET、能被 Cisco Talos 分类、忽略 headers；一个 key 只能一个 URL。([Webhook 指南](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))
5. **接收侧轮询**：`GET /api/v1/pix?inicio=<day>&fim=<day>&paginacao...`；因为窗口只有一天，调度器要每天跑，并处理分页。([Pix 列表](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))
6. **付款人姓名 enrichment**：`GET /payment-order/v1/pixrecebidos?inicio=<day>&fim=<day>`，映射 `pagador.nome`、`pagador.cpf/cnpj`；该端点不在 `/api/v1`。([Pix 列表](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))
7. **退款**：从 webhook/list 的 `devolucoes[]` 建退款记录；`rtrId` 关联原始 `endToEndId`；不要把 `Código de autenticação` 当 E2E。([Devolução 文档](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation))
8. **发送侧拉取**：`GET https://trust-open.api.santander.com.br/management_payments_partners/v1/workspaces/{workspace_id}/pix_payments?initialDate=...&finalDate=...&_limit=100&_offset=...`；映射 `transaction.endToEnd`、`transaction.value/date`、`beneficiary.name/documentNumber/ispb/bankCode`、`status`。([GET 文档](https://developer.santander.com.br/api/user-guide/transfers-pix))
9. **发送侧 webhook**：在 workspace 配 `webhookURL` + `pixPaymentsActive=true`；收到 `PAYED`/`REJECTED` 后回查 `GET /pix_payments/{id}`，因为官方没公开 webhook payload 是否含 `endToEnd`。([Webhook 文档](https://developer.santander.com.br/api/user-guide/transfers-pix))
10. **流水对账**：`GET /bank_account_information/v2/banks/90400888000142/statements`，按 90 天窗口拉最多 1 年；只把 `transactionId`/`historicComplement` 当候选，不写死为 E2E；`transactionDate` 只有日期，需要补时间或按日归并。([Consulta de Extrato](https://developer.santander.com.br/api/user-guide/balance-and-statement))
11. **回单解析**：新增 `ID/Transação` 规则（下一行 32 字符 `E...`），忽略 `Código de autenticação`；解析 `dd/mm/yyyy - HH:MM:SS`、`R$ n.nnn,nn`、掩码 CPF/CNPJ；2 页 PDF 的页脚不参与字段抽取。(回单样本: third-party upload (URL withheld))
12. **Open Finance 连接器**：把 Pluggy/Belvo/Klavi/Openi 之一接成 PF 和 PJ 的流水来源；用 `transactionId` 做去重候选，但 E2E 仍从回单/银行 API 来。([Pluggy](https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage)、[Klavi](https://docs.klavi.ai/connect/participant-institutions)、[Belvo](https://developers.belvo.com/pt-br/products/aggregation_brazil/aggregation-brazil-institutions)、[Openi](https://openi.com.br/integracoes/santander))
13. **证书/凭证运维**：A1 ICP-Brasil、完整链、2048 bits、clientAuth EKU、≥30 天；生产/homolog 分开；token 15 分钟；Pix scopes 至少 `pix.read`、`webhook.read/write`、`cob.write/read`、`cobv.write/read`。([Certificado](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation)、[认证博客](https://developer.santander.com.br/blog/authentication-and-authorization-in-the-developer-portal))
14. **不要做的事**：不要假设 webhook 覆盖 key/agency-account 转账；不要假设 `GET /pix` 能拉多天；不要把 `/pixrecebidos` 当成标准 BCB 路径；不要把 Santander 的 `transactionId` 当 E2E。([Notificações](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation)、[Pix 列表](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation)、[Consulta de Extrato](https://developer.santander.com.br/api/user-guide/balance-and-statement))

---

## JSON 断言与来源对照

| JSON 字段 | 值 | 依据（本文件中的来源） |
|---|---|---|
| `segments.personal` | true | [Open Finance 参与者](https://openfinancebrasil.org.br/quem-participa/) 的 `Banco Santander Pessoa Física`；[个人回单指南](https://www.santander.com.br/blog/para-voce/comprovantes-de-pagamento/) |
| `segments.company` | true | [Pix onboarding](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation)（PJ/CNPJ）；[Balance and statement](https://developer.santander.com.br/api/user-guide/balance-and-statement)（PJ） |
| `api_pix.offered` | yes | [Pix 产品页](https://developer.santander.com.br/api/visao-geral/pix-visao-geral) |
| `api_pix.who` | company | [Pix onboarding](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation)（Internet Banking PJ、mesmo CNPJ） |
| `api_pix.webhook` | yes | [Pix 产品页](https://developer.santander.com.br/api/visao-geral/pix-visao-geral)、[Notificações](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation) |
| `api_pix.webhook_auth` | mtls | [Webhook 证书公告](https://developer.santander.com.br/blog/generation-qrcode-webhook)、[Notificações](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation) |
| `api_pix.received_list` | yes | [Pix 列表文档](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation) |
| `api_pix.sandbox` | yes | [Pix 产品页](https://developer.santander.com.br/api/visao-geral/pix-visao-geral)（Choose sandbox or production）、[Pix onboarding](https://developer.santander.com.br/api/user-guide/pix-qr-code-generation) |
| `sent_pix.api` | yes | [Transfers 产品页](https://developer.santander.com.br/api/overview/transfers-pix)、[GET 文档](https://developer.santander.com.br/api/user-guide/transfers-pix) |
| `sent_pix.carries_e2e` | yes | [POST 文档](https://developer.santander.com.br/api/user-guide/transfers-pix) 的 `transaction.endToEnd` |
| `sent_pix.can_list_history` | yes | [GET 文档](https://developer.santander.com.br/api/user-guide/transfers-pix) 的 `initialDate`/`finalDate` 分页列表 |
| `sent_pix.webhook` | yes | [Webhook 文档](https://developer.santander.com.br/api/user-guide/transfers-pix) |
| `sent_pix.who` | company | [Transfers onboarding](https://developer.santander.com.br/api/user-guide/transfers-pix)（Workspace / empresas / PJ） |
| `statement_api.offered` | yes | [Balance and statement 产品页](https://developer.santander.com.br/api/overview/balance-and-statement) |
| `statement_api.carries_e2e` | no | [Consulta de Extrato](https://developer.santander.com.br/api/user-guide/balance-and-statement) 的完整字段列表与 OpenAPI（无 `endToEndId`） |
| `statement_api.carries_counterparty` | yes | [Consulta de Extrato](https://developer.santander.com.br/api/user-guide/balance-and-statement) 的 `partieCnpjCpf`、`partieCompeCode` 等 |
| `statement_api.who` | company | [Onboarding](https://developer.santander.com.br/api/user-guide/balance-and-statement)（PJ，exceto MEI） |
| `receipt.sample_published` | yes | 真实回单 PDF: third-party upload (URL withheld) |
| `open_finance.data_transmitter` | yes | [Open Finance 参与者](https://openfinancebrasil.org.br/quem-participa/)；[Pluggy](https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage)、[Belvo](https://developers.belvo.com/pt-br/products/aggregation_brazil/aggregation-brazil-institutions)、[Klavi](https://docs.klavi.ai/connect/participant-institutions)、[Openi](https://openi.com.br/integracoes/santander) 均以 Open Finance 列出 Santander 账户 |

---

## Unverified

以下项目没有从一手来源确认，或公开文档互相矛盾，DREX 落地前应实测/向 Santander 确认：

1. **回调是否真的追加 `/pix`**：OpenAPI callback key 是 `{$request.body#/webhookUrl}/pix`，但用户指南只写 POST 到注册 URL，未明确路径后缀；没有 Santander 凭证无法实测。
2. **Pix token 的最终路径**：指南 `/oauth/token`；OpenAPI `/api/v1/oauth`；认证博客 `/auth/oauth/v2/token`。三者不一致。
3. **Pix 生产/沙箱 base URL**：指南 `trust-pix-h.santander.com.br/api/v1` 与 `trust-pix.santander.com.br/api/v1`；OpenAPI server 是根域 + `/pix`，sandbox 是 `pix.santander.com.br/api/v1/sandbox/`。
4. **`GET /pix` 的历史保留期**：官方只说查询“当天清算”，并强制 `inicio == fim`；超过当天能否查、保留多少天，未写。
5. **webhook 重试的准确语义**：原文同时说“没有重试”和“再做 3 次连续尝试”；按“1 次初始 + 3 次重试”记录，但未实测。
6. **webhook 证书的根 CA 名称**：官方只给 bundle 主机和更新日期，没有公开根 CA 名称；本次两个 bundle 主机 DNS 均解析失败。
7. **发送侧 webhook payload**：官方只写 `PENDING_CONFIRMATION → PAYED/REJECTED`，没有字段清单，无法确认是否含 `transaction.endToEnd`、金额、时间。
8. **发送侧列表的最大日期跨度/保留期**：`initialDate`/`finalDate` 存在，但没写最大窗口和保留年限。
9. **Pix 接收是否允许 MEI**：文档只写“empresa / PJ / CNPJ”，没有像 Saldo e Extrato 那样明确排除 MEI；MEI 能否接入未确认。
10. **API 使用价格、最低合同、生产凭证 SLA**：门户与文档没有公开；只确认门户/文档免费和 PJ Pix 交易费率。
11. **自动邮件回单**：只确认 App 可手动“Compartilhar”到邮件；没有官方“自动发送到注册邮箱”的说明。`emails_receipt` 记为 unknown。
12. **回单分享的 MIME**：App 可保存/分享，但官方没写是 PDF、图片还是纯文本；目前只有 PDF 样本可确认文本层。
13. **Celcoin / Lina 是否支持 Santander**：Celcoin 文档本次返回 429 反爬页；Lina 未找到 Santander 条目。未写入 aggregators。
14. **`historicComplement` 是否可能是 txid**：字段示例 `TXID_HISTORIC_COMPLEM_123` 暗示与 txid 有关，但官方没有定义它等于 `txid` 或 `endToEndId`。
15. **`transactionId` 是否在部分 Pix 行等于 E2E**：官方只说“机构交易标识”，没有保证；本调研按“不是 E2E”处理。

---

## 主要来源

- Santander Developer Portal — Pix：<https://developer.santander.com.br/api/visao-geral/pix-visao-geral>；文档：<https://developer.santander.com.br/api/user-guide/pix-qr-code-generation>
- Santander Developer Portal — Transfers by Pix：<https://developer.santander.com.br/api/overview/transfers-pix>；文档：<https://developer.santander.com.br/api/user-guide/transfers-pix>
- Santander Developer Portal — Balance and statement：<https://developer.santander.com.br/api/overview/balance-and-statement>；文档：<https://developer.santander.com.br/api/user-guide/balance-and-statement>
- Santander — Webhook certificate update：<https://developer.santander.com.br/blog/generation-qrcode-webhook>
- Santander — Authentication and authorization：<https://developer.santander.com.br/blog/authentication-and-authorization-in-the-developer-portal>
- Santander — FAQ：<https://developer.santander.com.br/faq>
- Santander — Tabela de Serviços PJ（2026-09-01）：<https://cms.santander.com.br/sites/WPS/documentos/url-arq-pacotes-servicos-santander-pj-download-item1/26-09-01_184359_tabela-de-servicos-01-09-2026-1.pdf>
- 真实回单样本：third-party upload (URL withheld)
- 个人回单指南：<https://www.santander.com.br/blog/para-voce/comprovantes-de-pagamento/>
- PJ 回单/Extrato Pix 指南：<https://www.santander.com.br/blog/seus-negocios/extrato-pix-conta-pj/>
- 个人 Pix 页面：<https://www.santander.com.br/pagamentos/pix/>
- Open Finance Brasil — Quem participa：<https://openfinancebrasil.org.br/quem-participa/>
- Pluggy — Open Finance institutions coverage：<https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage>
- Klavi — Participant institutions：<https://docs.klavi.ai/connect/participant-institutions>
- Belvo — Brazil institutions：<https://developers.belvo.com/pt-br/products/aggregation_brazil/aggregation-brazil-institutions>
- Openi — Santander：<https://openi.com.br/integracoes/santander>
- BCB participants（仓库文件）：<https://github.com/VeigaPunk/drex/blob/main/server/data/participants.json>
- 已有 Open Finance Accounts API 调研：<https://github.com/VeigaPunk/drex/blob/main/docs/research/open-finance-accounts-api.md>
