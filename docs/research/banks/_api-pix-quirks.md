# API Pix 接收侧偏差目录（一个宽容 webhook adapter 的证据集）

- 调研日期：2026-12-07
- 范围：只回答一件事——真实 PSP 在**收款侧**（recebimento）如何偏离 Banco Central 的 API Pix 规范，从而让一个 webhook adapter 能同时接收所有来源。
- 仓库只读；本文与同名 `.json` 是仅有的产物。
- 规范基线：`bacen/pix-api` 2.10.0（2.11.0-rc1 仍是 RC）。仓库内的 `docs/research/bcb-pix-api.md` 已把规范文本梳理到行号，本文不重复论证规范本身，只引用其结论与 OAS 行号。

## 0. 结论（给实现者的五句话）

1. **“API Pix 兼容”不等于“同一个 webhook 能收”**：同一份 BCB 规范下，至少存在四种注册寻址（按 chave、按 CNPJ、按订单/应用、邮件人工）、三种路径行为（精确 URL、`+ /pix`、`?ignorar=` 关闭追加）和五种 payload 外形（`{"pix":[...]}`、裸数组、订单对象、薄事件、纯 header）。
2. **只有一部分银行真正暴露 BCB 的 `PUT /webhook/{chave}` + `POST {webhookUrl}/pix`**；大量 PSP（Asaas、Mercado Pago、PagBank、Cora、Stone）根本不提供 BCB webhook，它们的“Pix webhook”是自家订单/支付事件，必须按 PSP 写专用解码器。
3. **即使外形是 BCB 的，字段仍有历史变体**：Bradesco 2020 手册的 `e2edId`、`tx_id`、`informacao.pagador`、`devolucao`（对象）；Inter 的根裸数组；Efí 的 `devolucoes[]`-only 通知；Itaú 的 `x-itau-apikey` 与 CNPJ 寻址；BB 的 `gw-dev-app-key`/`x-developer-application-key`。
4. **认证在实践中有六种**：仅 mTLS；mTLS + URL 里的 HMAC（Efí）；mTLS + 静态 header token；HMAC-SHA256 签名（Mercado Pago）；`SHA-256(token + "-" + raw body)`（PagBank）；仅静态 header token（Asaas），以及纯 header 无 body（Cora）。规范只写了 mTLS。
5. **注册时“探活”是真实存在的**：Efí 会先发一个**不带客户端证书**的请求并期待被拒，再握手；Bradesco 沙箱用固定测试数据集，生产要先把公网 SSL 证书邮件给银行并等最多 5 个工作日；Asaas/PagBank/Mercado Pago 的“注册”只是存 URL，没有 BCB 式探活。

## 1. 规范基线（只列 adapter 必须知道的部分）

| 项 | 规范要求 | 证据 |
|---|---|---|
| 注册 | `PUT /webhook/{chave}`，body 只有 `webhookUrl`，`200` | [OAS 2.10.0 L2017–L2056](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2017-L2056) |
| 查询/删除 | `GET`/`DELETE /webhook/{chave}`；未注册 `404 WebhookNaoEncontrado` | [OAS L2084–L2126](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2084-L2126)，[L647–L652](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L647-L652) |
| 回调路径 | `POST {webhookUrl}/pix`（OAS callback key 原样拼接） | [OAS L2057–L2059](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2057-L2059) |
| 回调 body | `{"pix":[Pix,…]}`；`WebhookPixBody` 在 schema 上甚至没声明 `pix` 必填 | [OAS L4791–L4806](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L4791-L4806) |
| 回调认证 | `security: []`；正文说 mTLS；无 HMAC、无签名头、无事件 id | [OAS L2057–L2068](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2057-L2068) |
| 重试 | **不规定**；SLA 由每个 PSP 自定 | [OAS L2066–L2073](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2066-L2073)，[bcb-pix-api.md 第 6 节](../docs/research/bcb-pix-api.md) |
| 触发 | 仅“有 txid 且该 chave 注册了 webhook”的已收 Pix；退款到 `DEVOLVIDO`/`NAO_REALIZADO` 再触发一次 | [OAS L2059–L2066](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2059-L2066) |
| `Pix` 字段 | `endToEndId`、`txid?`、`valor`、`horario`、`infoPagador?`、`chave?`、`componentesValor?`、`devolucoes?`；**没有 `pagador`** | [OAS L8153–L8359](https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L8153-L8359) |

证据副本（本次下载，行号以这些副本为准）：`/fast/scratch/drex/tmp/efi-webhooks.txt`、`disc411.json`、`bradesco-pix-200.txt`、`bradesco-111.txt`、`sicredi-pix.txt`、`banrisul-pix2.txt`、`itau/spec.json`、`pagbank-webhooks.md`、`pagbank-auth.md`、`asaas/*.md`、`mp-webhooks.md`、`mp-pix.md`、`cora-notif.md`、`phpay/webhooks.md`、`phpay/inter.md`、`vippix/*.cs`、`issues/*.json`、`psp-list-76.txt`。

## 2. 偏差分类学（adapter 的维度）

### 2.1 回调路径

| 行为 | 谁 | 证据 |
|---|---|---|
| 精确 `{webhookUrl}`，**不追加** `/pix` | Inter（第三方实现者实测）；Efí 用 `?ignorar=` 主动关闭追加；Mercado Pago / Asaas / PagBank / Cora 本身就是精确 URL | `phpay/inter.md:153–166`（“A notificação chega na URL que você cadastrou”）；`efi-webhooks.txt:935–940`；`mp-webhooks.md`；`asaas/docs_receba-eventos...md`；`pagbank-webhooks.md:17`；`cora-notif.md:46` |
| 追加 `/pix` | 规范；Efí 默认；Itaú（第三方适配器注释）；Bradesco 2020 明确 | `efi-webhooks.txt:935–940`；`sistem-atc/bank-sdk .../WebhookMethods.php` 注释（`/pix`）；`bradesco-pix-200.txt:2861–2864` |
| 路径参数不是 chave | Itaú 早期：`PUT …/pix_recebimentos/v2/webhook/{CNPJ}`，且“一个应用只能一个 URL、只有 CNPJ 可用” | [discussion #411 评论 2021-11-29](https://github.com/bacen/pix-api/discussions/411#discussioncomment-1716723)；见 `disc411.json` |
| 完全无 `/webhook` | PagBank（订单 `notification_urls`）、Mercado Pago（应用/支付级 URL）、Cora（endpoint 注册）、Asaas（webhook 配置） | 同上 |
| 尾部斜杠 | 注册示例普遍带 `/`（Bradesco、Efí、Sicredi 的 `webhookUrl` 示例）；规范不规范化 `//pix` | `bradesco-111.txt:5116`；`efi-webhooks.txt:1165`；`bcb-pix-api.md` §3.2 |

### 2.2 Envelope 外形

| 外形 | 谁 | 例子/证据 |
|---|---|---|
| `{"pix":[… ]}` | BCB 规范；Efí 默认；BB/Sicredi/Banrisul/Sicoob 预期（未见反例）；Bradesco 1.1.1 示例 | `bradesco-111.txt:5211–5225`；Efí 文档示例经 `phpay/webhooks.md:130` 归纳 |
| 根裸数组 `[…]` | **Inter**（实测；标准 envelope 会静默丢单） | `phpay/inter.md:191–205`；`phpay/webhooks.md:132,147` |
| `{"pix":[…]}` **或** `{"devolucoes":[…]}` | Efí：退款通知可能只带 `devolucoes`；无事件字段 | `phpay/webhooks.md:130` |
| 订单对象（`id`,`reference_id`,`charges[]`,`payment_method.pix.end_to_end_id`），**无事件字段** | PagBank Orders API | `pagbank-webhooks.md:17,20–90` |
| 薄事件 `{"id","live_mode","type","action","data":{"id"}}` | Mercado Pago；必须再 GET | `mp-webhooks.md`（x-signature 段） |
| `{"id","event","dateCreated","payment":{…}}` | Asaas；`payment.pixTransaction` 是字符串 id，不是 e2e | `asaas/docs_receba-eventos...md:17–40`；`asaas/p-retrieve-a-single-payment.md:534` |
| **无 body，全在 header** | Cora：`webhook-event-id`、`webhook-event-type`、`webhook-resource-id` | `cora-notif.md:46–55` |

### 2.3 字段名与类型

- **Bradesco 2020 表格**：`e2edId`（不是 `endToEndId`）、`tx_id`（下划线）、`Horário`（首字母大写）、`Pagador`、`informacao.pagador`（点号）、`devolucao` 为**对象**；同一 PDF 的示例 JSON 又写 `endToEndId`/`txid`/`pagador`/`infoPagador`/`devolucoes`（数组）。→ 同一文档自相矛盾，接收方必须同时接受两套。证据：`bradesco-pix-200.txt:2878,2898,1436,2960` 与 `bradesco-pix-200.txt:2715–2755`（示例）。
- **Bradesco 1.1.1（2026）**：示例重新只写 `endToEndId`/`txid`/`valor`/`componentesValor`/`horario`/`pagador`；但字段表用了 `pix.nome.pagador`、`pix.cpf.pagador`、`pix.cnpj.pagador` 这种“点号路径”命名，且把 `pagador` 标为必填。→ 与 BCB `Pix` schema 不一致，且**多出 `pagador`**。证据：`bradesco-111.txt:5211–5255,5244–5265`。
- **Inter**：`devolucoes` 是**对象**而非数组；`componentesValor.original.valor` 是数字 `100`，同一条的 `valor` 是字符串 `"110.00"`。证据：`phpay/inter.md:191–215`（其称“两个字段在类型与数量级上互相矛盾”）。
- **PagBank**：金额是整数分（`"value": 500`），时间是带 `-03:00` 的本地偏移（`"2020-11-21T23:23:22.69-03:00"`），e2e 在 `payment_method.pix.end_to_end_id`（下划线）。证据：`pagbank-webhooks.md:20–90`。
- **Mercado Pago**：支付响应只有 `point_of_interaction.transaction_data`（`qr_code`、`qr_code_base64`）与 `transaction_details.transaction_id: null`；**没有 `endToEndId`/`txid`**。证据：`mp-pix.md:366`（响应 JSON）；issue #76 评论亦明确“MP 不提供 API Pix、没有 E2EID、不能控制 txid”。→ 只能合成 id。
- **Asaas**：`payment.pixTransaction` 是“Unique identifier of the Pix transaction”的**字符串**，`pixQrCodeId` 是静态码 id；`transfer` 才有 `endToEndIdentifier`（出账）。证据：`asaas/p-retrieve-a-single-payment.md:534`；`asaas/docs_webhook-para-transferencias.md:83`。
- **Efí**：`devolucoes` 可能是数组，也可能是单对象（官方 `pixWebhook1` 示例的已知缺陷，见仓库 `bcb-pix-api.md` §8）；通知不带事件名，靠“有 `valor`+`endToEndId`+`horario` ⇒ 收款；只有 `devolucoes` ⇒ 退款”判定。证据：`phpay/webhooks.md:130,147`。
- **时间**：BCB 示例用 `…Z`；PagBank 用 `-03:00`；Cora 的 header 无时间戳；Bradesco 1.1.1 示例 `2023-09-13T11:27:37.293Z`。→ 解析器必须接受带/不带时区、带毫秒/不带毫秒。
- **金额**：BCB 字符串 `\d{1,10}\.\d{2}`；Inter 的 `componentesValor` 数字；PagBank 整数分；Asaas `value` 数字（雷亚尔）。→ 不能全局按“分”或“雷亚尔”猜，必须按 PSP profile。

### 2.4 认证实践

| 方式 | 谁 | 证据 |
|---|---|---|
| 仅 mTLS | 规范；Efí、Inter、Itaú、Sicredi、Sicoob（生产）、Bradesco（生产）、Banrisul | `efi-webhooks.txt:20–35`；`phpay/webhooks.md:47–49`；`sicredi-pix.txt:478–492` |
| mTLS + URL 里的 HMAC 参数 | Efí 建议：把 `?hmac=…` 放进注册 URL，回调原样带回 | `efi-webhooks.txt:904–929` |
| mTLS + IP allowlist | Efí：`34.193.116.226` | `efi-webhooks.txt:903` |
| mTLS + 静态 header token | Asaas：`asaas-access-token`（客户自定义 `authToken`，只在创建响应返回一次） | `asaas/criar-novo-webhook-pela-api.md:73–95` |
| HMAC-SHA256 签名头 | Mercado Pago：`x-signature: ts=…,v1=…`，manifest 为 `id:[data.id];request-id:[x-request-id];ts:[ts]`；必须用 URL query 的 `data.id` | `mp-webhooks.md`（“Validate notification origin”段） |
| `SHA-256(token + "-" + raw body)` | PagBank：`x-authenticity-token`；body 必须原始字节、不得格式化 | `pagbank-auth.md:20–36,80–84` |
| 无签名，靠 mTLS | Efí、Inter（`phpay` 明确对两者抛 `NotImplementedException`，因为 mTLS 已覆盖） | `phpay/webhooks.md:47–49` |
| 仅共享 secret / 平台 token | Cora 的 header 无签名；Asaas 的 token 不签 body | `cora-notif.md`；`phpay/webhooks.md:51` |

### 2.5 注册时的探活

| PSP | 行为 | 证据 |
|---|---|---|
| Efí | 注册后发**测试通知**；先发一个**不带客户端证书**的请求，期待被拒（验证你要求 mTLS），再带证书握手；TLS ≥1.2 | `efi-webhooks.txt:20–35,935–940` |
| Bradesco | 沙箱：固定测试数据集，仅契约测试、不产生事件；生产：先把公网 SSL 证书 zip 邮件到 `governancaapis@bradesco.com.br`，SLA 最多 5 个工作日 | `bradesco-111.txt:5085–5095,5317–5342` |
| Asaas | 只是保存 URL；`authToken` 由客户在创建时定义；无 BCB 式探活 | `asaas/criar-novo-webhook-pela-api.md` |
| PagBank | 按订单的 `notification_urls`，保存即生效 | `pagbank-webhooks.md:17` |
| Mercado Pago | 应用级或支付级 `notification_url`；没有 BCB 式探活；QR Code 集成不能在面板配置通知 | `mp-webhooks.md`；`mp-addinfo`（QR Code 段） |
| Cora | 注册 endpoint 时配置 `connectionTimeout`/`readTimeout`；内网地址直接不投递 | `cora-notif.md:95–104` |
| Inter | 未见探活；但有投递日志 `callbacks()` 和 `retryCallbacks` | `phpay/inter.md:169–183` |

### 2.6 重试与 ACK

| PSP | 重试 | ACK/超时 |
|---|---|---|
| 规范 | 不规定 | 只定义接收方返回 `200` |
| Inter | 自动 4 次：20、30、60、120 分钟；之后只能 `retryCallbacks`（每次最多 50 个 txid） | 见 `phpay/inter.md:182–183,177` |
| Asaas | 未确认则重试；连续 **15** 次失败可暂停队列 | `asaas/docs_receba-eventos...md:209` |
| Cora | 最多 3 次；`404/410` 视为永久失败不重试；其他错误/超时重试 | `cora-notif.md:95–104`；默认 `connectionTimeout=1000ms`、`readTimeout=2000ms` |
| Mercado Pago | 一般 topic 有重试；`stop_delivery_op_wh` 等特殊 topic **不重试**（非 200/201 即丢） | `mp-addinfo`（“Fraud alerts”段） |
| Efí | 未见公开次数；注册探活报错包含 `ECONNRESET/EPIPE`、超时、非 2xx | `efi-webhooks.txt:940–975` |
| 其他 | `unknown` | 见未验证清单 |

### 2.7 Token 端点与 scope

| PSP | Token | Scope | 证据 |
|---|---|---|---|
| BB | `https://oauth.bb.com.br/oauth/token`（prod）/`https://oauth.hm.bb.com.br/oauth/token`（homolog）；社区 SDK 还有 `oauth.sandbox.bb.com.br` | 规范 scope；另需 developer app key | `vippix/BancoDoBrasil.cs:43–52`；`sdk-api-pix-bb/README.md:62–70` |
| Itaú | spec 写 `https://oauthd.itau/identity/connect/token`；适配器用 `https://sts.itau.com.br/as/token.oauth2`，沙箱 `https://devportal.itau.com.br/api/jwt` | **spec 的 scopes 为空对象 `{}`**；不发 scope | `itau/spec.json#/components/securitySchemes/OAuth2`；`vippix/Itau.cs:37–45` |
| Bradesco | `POST /v2/oauth/token`（Pix，Basic）；另一套 `POST /auth/server-mtls/v2/token`（Open API，凭据在 body） | 2020 手册示例 `OAuth2: [webhook.write]`；1.1.1 未复述 | `sistem-atc/bank-sdk config/banks.php`（bradesco oauth 段）；`bradesco-pix-200.txt` swagger 片段 |
| Santander | `https://trust-pix.santander.com.br/oauth/token`；homolog `https://pix.santander.com.br/sandbox/oauth/token`；`grant_type` 在 **query**，凭据在 form | 适配器不发 scope | `vippix/Santander.cs:41–71` |
| Sicoob | Keycloak：`https://auth.sicoob.com.br/auth/realms/cooperado/protocol/openid-connect/token`；**生产不带 client_secret**；沙箱用固定 portal token（24h） | 未公开 | `vippix/Sicoob.cs:18–63` |
| Sicredi | `POST https://api-pix.sicredi.com.br/oauth/token`（Basic，form） | `cob.read cob.write pix.read webhook.read webhook.write`，空格或 `+` 分隔；`expires_in` 文档写“毫秒”但示例 3599（秒） | `sicredi-pix.txt:305–348` |
| Inter | `https://cdpj.partners.bancointer.com.br/oauth/v2/token`；沙箱 `cdpj-sandbox.partners.uatinter.co`；凭据在 form body | **scope 必填**；每 token 只覆盖所请求 scope；限 5 次/分钟；约 1 小时 | `vippix/Inter.cs:33–49`；`phpay/inter.md:60–72` |
| Efí | `https://pix.api.efipay.com.br/oauth/token`；凭据以 **JSON** 发送（非 form） | 按应用授予 | `vippix/Efi.cs:35–49` |
| Banrisul | `https://mtls-api.banrisul.com.br/auth/oauth/v2/token`；官方说 Basic，库实现把凭据放 form body（**冲突**） | 列出 `webhook.read/write` 等完整列表 | `banrisul-pix2.txt:187–250`；`vippix/Banrisul.cs:36–40` |
| C6 | `https://baas-api.c6bank.info/v1/auth`（prod）/`baas-api-sandbox.c6bank.info/v1/auth` | 默认不发 scope | `vippix/C6Bank.cs:25–34` |
| Asaas | 无 OAuth：API 头 `access_token`；webhook 头 `asaas-access-token` | — | `asaas/docs_autenticação-1.md:15` |
| PagBank | 平台 token（Orders API）；webhook 用同一 token 做 SHA-256 | — | `pagbank-auth.md:20–36` |
| Mercado Pago | `Authorization: Bearer <access_token>`（平台） | — | `mp-webhooks.md` |
| Cora | 平台 OAuth/私钥证书（Integração Direta） | — | `cora-llms.txt` |

### 2.8 证书形态

| PSP | 交给客户什么 | 你要信任什么 | 证据 |
|---|---|---|---|
| Efí | 生产/ homolog 的 `certificate-chain-{prod,homolog}.crt` | Efí 的链；客户端证书用于 API | `efi-webhooks.txt:53–59` |
| Sicredi | `.CER`（客户端）+ 完整链 `.CER` + 可选 `webhook-sicredi.CER` + `.KEY` | Sicredi 完整链；可选校验 webhook 证书 | `sicredi-pix.txt:193–197,478–492` |
| Bradesco | 客户端公钥证书 zip（SSL OV/EV，CN=URL，≥1 年）；银行证书在门户 CERTIFICADOS | Bradesco 证书；你的证书 CN 必须是回调 URL | `bradesco-111.txt:5317–5360` |
| Itaú | 旧文档给 CA zip（`developer.itau.com.br/docs/ca-cert.zip`，现 TLS 握手失败）；生产 mTLS，沙箱无证书 | Itaú CA，且要校验 CN | issue #313；`vippix/Itau.cs:43` |
| Inter | `.crt` + `.key`（创建集成时下载） | Inter 链；API 与 token 都要 mTLS | `phpay/inter.md:33–45`；`vippix/Inter.cs` |
| Sicoob | 生产 e-CNPJ；沙箱固定 token、无证书 | Sicoob 链 | `vippix/Sicoob.cs:18–24,52` |
| BB | 生产证书；沙箱/开发不需要（社区适配器） | BB 链 + developer app key | `vippix/BancoDoBrasil.cs:52` |
| Santander | 生产/预生产 mTLS；沙箱不需要 | 发布过 `bundle-pix.api.webhook.santander.com.br` 链（仓库研究引用；本次博客页只返回 JS 壳，未复核） | `vippix/Santander.cs:53–54` |
| Banrisul | mTLS 主机 | Banrisul 链 | `banrisul-pix2.txt:194` |
| PagBank/MP/Asaas/Cora | 无客户端证书（平台 token/签名） | — | 各自文档 |

## 3. 逐 PSP 卡片

> ISPB 均取自 `server/data/participants.json`（2026-12-07 版本）。找不到的写 `unknown`，不臆造。

### 3.1 Banco do Brasil — ISPB `00000000`

- 官方：API Pix v2，仅 PJ；资源含 cob/cobv、已收 Pix、退款、webhook、location（[BB API Pix](https://www.bb.com.br/site/developers/api-pix/)）。
- **注册**：BCB 形状 `PUT /webhook/{chave}`，但路径前缀是 `/pix/v2`（社区适配器）且早期被记为 `/v1` 前缀（#76）。生产 `https://api-pix.bb.com.br/pix/v2`，homolog `https://api.hm.bb.com.br/pix/v2`；token 见 2.7。证据：`vippix/BancoDoBrasil.cs:43–49`；`psp-list-76.txt:13`。
- **非标准 app key**：社区 SDK 把 `gw-dev-app-key` 作为**query 参数**（沙箱；生产 `gw-app-key`），README 明确 `developer_application_key`；issue #435 的客户报告是 header `X-Developer-Application-Key`，BACEN 维护者回复“标准里没有 x-api-key”。→ 两代 API/两种放置方式并存，必须按账号配置。证据：`sdk-api-pix-bb/lib/Api/QrCodesApi.php:337`；`sdk-api-pix-bb/README.md:62–72`；`issues/435.comments.json`。
- **证书**：社区适配器称仅生产要求 mTLS（`vippix/BancoDoBrasil.cs:52`）；2021 年有“BB 没有 mTLS”之说，2026 年 #670 又称 BB 对 webhook 有证书要求。→ 以合同为准，不能假设。
- **回调**：路径后缀、envelope、字段名均**未找到官方字段级样例**（门户 403 / headless 只渲染壳）。按 BCB `{"pix":[…]}` + `/pix` 兼容，另接受精确 URL。→ `unknown`，列入未验证。
- **惊喜**：开发环境把所有权当成一个账号（#76），多租户测试会串数据；FAPI/CIB（页面 FAQ）。

### 3.2 Itaú — ISPB `60701190`

- 官方 OpenAPI（镜像）：`APIs Regulatórias Pix Recebimentos` v2.69.28，server `https://secure.api.itau/pix_recebimentos/v2`；路径含 `/webhook` 与 `/webhook/{chave}`。证据：`itau/spec.json`（`info`、`servers`、`paths`）。
- **认证双头**：`OAuth2`（tokenUrl `https://oauthd.itau/identity/connect/token`，**scopes 为空**）+ 每个操作必填 `x-itau-apikey`（UUID 正则）。证据：`itau/spec.json#/components/securitySchemes`、`#/components/parameters/x-itau-apikey`。
- **注册变体**：2021 年实测 `PUT …/pix_recebimentos/v2/webhook/{CNPJ}`，且“一个应用只能一个 URL、只有 CNPJ 能注册”。证据：[discussion #411](https://github.com/bacen/pix-api/discussions/411)（评论 2021-11-29）。
- **路径后缀**：官方 spec 未写 callbacks；第三方适配器注释明确“通知 URL 会追加 `/pix`”。证据：`sistem-atc/bank-sdk .../Itau/Endpoints/RecebimentosPix/WebhookMethods.php` 类注释；#76 把 Itaú列为“文档仅注册用户可见”。
- **证书**：生产 mTLS，沙箱无；旧 CA zip URL 现在 TLS 握手失败（本次 `curl` exit 35）。证据：`vippix/Itau.cs:43`；issue #313。
- **惊喜**：`x-itau-apikey` 不是 OAuth scope；`x-correlationID` 可选；`x-sandbox-token` 只在沙箱；“手工输入 agência/conta 的收款不通知”（spec `/webhook/{chave}` 描述）。
- **未知**：真实回调字段样例（官方 spec 无 example）；`/webhook`（无 chave）与 `/webhook/{chave}` 的取舍。

### 3.3 Bradesco — ISPB `60746948`

- 官方 1.1.1（2026，93 页）：`PUT https://qrpix.bradesco.com.br/v2/webhook/{chave_pix}`；沙箱 `https://openapisandbox.prebanco.com.br/v2/webhook/{chave_pix}`；成功 `200`。证据：`bradesco-111.txt:5095–5135`。
- **注册测试**：沙箱用固定测试数据集，仅契约测试、不产生事件；生产必须先邮件公网 SSL 证书，SLA 5 个工作日。证据：`bradesco-111.txt:5085–5095`。
- **证书**：SSL OV/EV（DV 不接受），CN 必须是回调 URL，≥1 年；zip 发 `governancaapis@bradesco.com.br`；同时把 Bradesco 证书设为受信。证据：`bradesco-111.txt:5317–5360`。
- **回调 payload**：示例 `{"pix":[{endToEndId,txid,valor,componentesValor,horario,pagador:{cpf,nome}}]}`——**多出 `pagador`**；字段表又用 `pix.nome.pagador`/`pix.cpf.pagador`/`pix.cnpj.pagador` 并标必填。证据：`bradesco-111.txt:5211–5265`。
- **旧版（2020）**：`PUT /webhook`（无 chave）；成功 `201`；表格字段 `e2edId`、`tx_id`、`Horário`、`Pagador`、`informacao.pagador`、`devolucao`（对象）；示例却用规范名。回调明确 `POST {webhookUrl}/pix`。证据：`bradesco-pix-200.txt:2800–2900,2861–2864`。
- **Token**：Pix 用 `POST /v2/oauth/token`，Basic；Open API 另一套 `POST /auth/server-mtls/v2/token`，凭据在 body。证据：`sistem-atc/bank-sdk config/banks.php`（bradesco oauth 段）。
- **惊喜**：#670 说 Bradesco 要求 CN 含“razão social + CNPJ”（与 1.1.1 的“CN=URL”不同——两套要求可能分别针对 API 证书与 webhook 证书）；`pagador` 不在 BCB schema。

### 3.4 Santander — ISPB `90400888`

- 官方门户（Pix QR Code Generation、Transfers by Pix、callback）与文档页均为登录/JS 壳；本次抓取只得到 10,454 字节的 CSP 外壳和页脚。→ 记录为访问失败。
- **环境偏差**（#76）：Homologação 用 `/sandbox` 路径而不是 `-h` 主机；另有“额外参数”违反 API-Pix 或 OAuth 2.0。证据：`psp-list-76.txt:17,32`。
- **主机/认证**（第三方适配器）：prod `https://trust-pix.santander.com.br/api/v1`；预生产 `https://trust-pix-h.santander.com.br/api/v1`；homolog `https://pix.santander.com.br/api/v1/sandbox`；token 的 `grant_type` 在 **query**、凭据在 form；沙箱不要求证书，预生产/生产要求。证据：`vippix/Santander.cs:41–71`。
- **证书链**：仓库研究引用 Santander 公告：生产 `bundle-pix.api.webhook.santander.com.br`，2026-02-11 更新；本次原文页不可读。→ `unverified`。
- **回调路径/envelope**：`unknown`（文档门禁）。按 BCB 兼容并允许精确 URL。
- **惊喜**：token 端点与资源主机不同；`grant_type` 放 query 的实现很少见。

### 3.5 Sicoob — ISPB `02038232`

- 官方门户是 Angular SPA；API 目录接口 `https://api.sicoob.com.br/portal-developers/v2/apis` 返回 `401 {"httpMessage":"Unauthorized","moreInformation":"Invalid client id or secret."}`；没有公开 spec。→ 记录为访问失败。
- **适配器证据**：prod `https://api.sicoob.com.br/pix/api/v2`；homolog `https://sandbox.sicoob.com.br/sicoob/sandbox/pix/api/v2`；token 用 Keycloak `auth.sicoob.com.br/auth/realms/cooperado/protocol/openid-connect/token`；**生产不带 client_secret**；沙箱用门户固定 token（24h）、不发 token 请求、不要证书；生产 e-CNPJ mTLS。证据：`vippix/Sicoob.cs:18–63`。
- **额外参数**：#76 记“Requer parâmetro adicional em violação ou a API-Pix ou a OAuth 2.0”，但未写参数名。→ `unknown`，必须向 Sicoob 合同确认。
- **回调**：无公开样例；按 BCB。ISPB 注意：Sicoob 是中心化 API、但账户属于各 singulares（participants.json 中有大量 `SICOOB ...` ISPB）；适配器不能把 `02038232` 当所有 key 的 ISPB。
- **惊喜**：沙箱 token 是“门户里的固定字符串”，不是 OAuth 流程；生产 token 无 secret，意味着只靠 mTLS 识别客户端。

### 3.6 Sicredi — ISPB `01181521`（但账户在 cooperadas）

- 官方《Guia Técnico de Integrações API Pix》（2024-12，44 页）：`PUT /webhook/{chave}`；TLS 443、公网 CA 证书、CN 建议=域名；必须安装 Sicredi 完整链；可选校验 `webhook-sicredi.CER`。证据：`sicredi-pix.txt:424–492`。
- **Token**：`POST https://api-pix.sicredi.com.br/oauth/token`，Basic，`grant_type=client_credentials`，scope 空格或 `+` 分隔；`expires_in` 描述为“毫秒”但示例 `3599`（秒）。证据：`sicredi-pix.txt:305–348`。
- **版本混用**：cobrança imediata 在 `/api/v3`，而 Pix/退款/webhook 仍 `/api/v2`（适配器注释）。证据：`vippix/Sicredi.cs:48–55`。
- **ISPB 陷阱**：手册写“CNPJ da Sicredi Matriz”，但账户由 cooperadas 持有（#76 的 `s` 注）。证据：`psp-list-76.txt:36`。
- **回调**：没有 payload 样例；按 BCB `{"pix":[…]}` + `/pix`。→ 部分 `unknown`。
- **惊喜**：文档把 `expires_in` 单位写错；证书是 `.CER` 全家桶而不是 P12。

### 3.7 Inter — ISPB `00416968`

- 官方 webhook 指南存在（`/docs/webhooks/callback-webhook`、`/como-config-webhooks`、`/validar-url-do-webhook`），但页面全部返回同一个 85,148 字节 SPA 壳；sitemap 可列出 URL。→ 访问受限，记录。
- **两个硬偏差**（多 PSP 库实测）：① 回调 body 是**根裸数组**，没有 `{"pix":[…]}`；② `devolucoes` 是**对象**，标准是数组。证据：`phpay/inter.md:191–215`；`phpay/webhooks.md:132,147`。
- **路径**：通知发到**注册的 URL 本身**，不追加 `/pix`；`phpay` 特别指出 `/pix` 是 Itaú 的 quirk，不是 Inter。证据：`phpay/inter.md:153–166`。
- **重试**：自动 4 次（20/30/60/120 分钟）；之后 `retryCallbacks`（≤50 txid/次）；有投递日志 `callbacks()`（`sucesso`,`httpStatus`,`mensagemErro`,`numeroTentativa`）。证据：`phpay/inter.md:169–183`。
- **Token**：scope 必填、每 scope 一个 token、限 5 次/分钟、约 1 小时；主机与沙箱见 2.7；`x-conta-corrente` 仅多账户时必填。证据：`phpay/inter.md:60–72`；`vippix/Inter.cs:33–54`。
- **证书**：`.crt` + `.key`，API 与 token 全走 mTLS。证据：`phpay/inter.md:33–45`。
- **惊喜**：Inter 自己文档示例里 `componentesValor.original.valor` 是数字、`valor` 是字符串；`GET /webhook` 在错误表里出现但实际不提供（`phpay/inter.md` “O que ficou de fora” 段）。

### 3.8 Efí — ISPB `09089356`

- 官方 webhook 文档：`PUT /v2/webhook/:chave`，成功 `201`（BCB 是 200）；`GET /v2/webhook` 的 `inicio`/`fim` 是**必填**（BCB 是可选）；一个 URL 可挂多 key，一个 key 只能一个 URL。证据：`efi-webhooks.txt:930–1165`。
- **测试通知 + `/pix` 追加**：注册即发测试通知；真实通知在注册 URL 后追加 `/pix`；加 `?ignorar=` 可关闭追加（实现上检查该参数）。证据：`efi-webhooks.txt:935–940,959`。
- **mTLS 探活**：先发**不带证书**的请求，期待你拒绝；再带证书握手；TLS≥1.2；错误包含“A autenticação de TLS mútuo não está configurada na URL informada”“A URL informada está inacessível”“tempo limite”。证据：`efi-webhooks.txt:20–35,940–975`。
- **额外认证**：IP allowlist `34.193.116.226`；URL 里放 `?hmac=`；证书链 `certificados.efipay.com.br/webhooks/certificate-chain-prod.crt`。证据：`efi-webhooks.txt:57,903–929`。
- **Token**：`https://pix.api.efipay.com.br/oauth/token`，凭据以 **JSON** 发送（`vippix/Efi.cs:47–49`）——很多 OAuth 服务器只吃 form，这是 Efí 的怪点。
- **回调体**：`{"pix":[…]}` 或 `{"devolucoes":[…]}`（无事件名）；`devolucoes` 可能对象可能数组。证据：`phpay/webhooks.md:130,147`。
- **惊喜**：`201` vs `200`；`GET /webhook` 必填日期；`?ignorar=` 是 URL 级 hack；注册探活与真实通知路径不同（测试发到不带 `/pix` 的 URL）。

### 3.9 PagBank / PagSeguro — ISPB `08561701`

- **这是两套东西**：① BCB API Pix（#76 把 PagSeguro 列为“看似兼容”，Postman 文档）；② Orders API 的 Pix + webhook（官方当前主推）。下面的 webhook 属于 ②。
- **注册**：订单 payload 里的可选 `notification_urls`；没有 `/webhook/{chave}`。证据：`pagbank-webhooks.md:17`。
- **Envelope**：完整订单对象（`id`,`reference_id`,`charges[]`,`qr_code[]`），**没有事件字段**；类型从 `charges[].status` 推断。证据：`pagbank-webhooks.md:20–90`；`phpay/webhooks.md:131`。
- **字段**：`charges[].payment_method.pix.end_to_end_id`（下划线）；金额整数分；时间 `-03:00`。证据：`pagbank-webhooks.md:80–90`。
- **认证**：`x-authenticity-token: sha256(token + "-" + rawBody)`；body 不能格式化；比较用常量时间。证据：`pagbank-auth.md:20–36,80–84`。
- **惊喜**：没有事件名；同一订单可多次通知；金额单位是分；e2e 在深层路径。

### 3.10 Mercado Pago — ISPB `10573521`

- **不是 API Pix**（#76 评论：MP 不提供 API Pix，不能控制 txid，没有 E2EID）。证据：`issues/76.comments.json`（2021-05-28 评论）。
- **Envelope**：`{"id","live_mode","type","action","data":{"id"}}`；Pix 支付 topic 为 `payment`；必须再 `GET /v1/payments/{id}`。证据：`mp-webhooks.md`（“Validate notification origin”段）。
- **认证**：`x-signature: ts=…,v1=…`，HMAC-SHA256，manifest `id:[data.id];request-id:[x-request-id];ts:[ts]`；`data.id` 从 **URL query** 取；大小写敏感处理（文档要求 `data.id` 大写转小写）。证据：`mp-webhooks.md`。
- **Pix 资源**：响应里有 `point_of_interaction.transaction_data.qr_code`/`qr_code_base64`，`transaction_details.transaction_id: null`；**无 endToEndId**。证据：`mp-pix.md:366`。
- **注册**：应用级 Webhooks 或支付级 `notification_url`；QR Code 集成**不能在面板配置**，且**不能**用 `x-signature` 验证（官方明说）。证据：`mp-webhooks.md`；`mp-addinfo`（QR Code 段）。
- **重试**：一般 topic 有；特殊 topic（如 `stop_delivery_op_wh`）非 200/201 即丢，不重试。证据：`mp-addinfo`（Fraud alerts 段）。
- **惊喜**：薄事件 + 二次 GET；QR 通知无法验签；Pix 无 e2e → 只能合成 id。

### 3.11 Asaas — ISPB `19540550`

- **专有 API**（#560 明确列 Asaas 为“API Pix  proprietária”，不是 BCB）。证据：`issues/560.json`。
- **注册**：`POST /v3/webhooks`（或面板）；客户自定义 `authToken`，只在创建响应返回一次；`sendType` = `SEQUENTIALLY`/`NON_SEQUENTIALLY`。证据：`asaas/criar-novo-webhook-pela-api.md:21,68–95,119`。
- **Envelope**：`{"id","event","dateCreated","account","payment":{…}}`；事件如 `PAYMENT_RECEIVED`。证据：`asaas/docs_receba-eventos...md:17–40`；`asaas/webhook-para-cobrancas.md:88–121`。
- **认证**：header `asaas-access-token`（等于自定义 authToken）；API 本身用 `access_token` header（非 Bearer）。证据：`asaas/criar-novo-webhook-pela-api.md:78`；`asaas/docs_autenticação-1.md:15`。
- **标识**：`payment.pixTransaction` 是字符串 id（不是 e2e）；`pixQrCodeId` 是静态码 id；出账 `transfer.endToEndIdentifier` 才有 e2e。证据：`asaas/p-retrieve-a-single-payment.md:534`；`asaas/docs_webhook-para-transferencias.md:83`。
- **重试**：未确认则重试；连续 15 次失败可暂停队列。证据：`asaas/docs_receba-eventos...md:209`。
- **惊喜**：没有 e2e；金额 `value` 是数字雷亚尔；时间 `"2024-06-12 16:45:03"` **无时区**（空格分隔）——见示例。

### 3.12 Banrisul — ISPB `unknown`（participants.json 只有 `92934215 BANRISUL PAGAMENTOS IP`，银行主体未列出）

- 官方文档实际渲染的是 **BCB API Pix 2.10.0 全量 spec**（Redocly，标题 “API Pix (2.10.0)”，含 BCB 支持邮箱），Banrisul 只替换了 host/token：
  - API prod `https://mtls-api.banrisul.com.br/pix/api-mtls`；homolog `https://mtls-api-h.banrisul.com.br/pix/api-mtls`。
  - token `https://mtls-api.banrisul.com.br/auth/oauth/v2/token`；官方说 `Authorization: Basic`，body `grant_type` + `scope`；scope 列表含 `webhook.read/write`、`webhookrec.*`、`webhookcobr.*`。
  - 证据：`banrisul-pix2.txt:187–250,1637,2375`。
- **偏差**：路由/字段无偏差（官方就是 BCB spec）；认证实现有冲突：官方文档说 Basic，社区库把 client_id/secret 放 **form body**（`vippix/Banrisul.cs:36–40`）。→ `unverified`，两种都要试。
- **回调**：BCB `POST {webhookUrl}/pix` + `{"pix":[…]}`（页面含 BCB callback 文本）。
- **惊喜**：文档把 BCB 规范整页搬来，容易误以为是 Banrisul 自有字段；token 主机与 API 主机相同（`mtls-api`），不是常见 `oauth.*`。

### 3.13 Caixa — ISPB `00360305`

- 官方技术手册 PDF URL 现在 **50 次重定向后失败**（`curl: (47) Maximum (50) redirects followed`）——记录为访问失败。
- 仓库已有研究：`GET /pix` 与 `/webhook/{chave}` 只出现在 Pix Automático 手册的**错误目录**，正文只展开 `/rec`、`/cob`、`/cobv`、`/cobr`；认证是 OIDC/OAuth2 + `apikey` header，**未文档化 mTLS**。证据：`docs/research/bank-apis-incumbents.md`（Caixa 段）。
- **适配器结论**：不能假设 Caixa 提供 BCB webhook；若合同确认，再按 `apikey` + 可能无 mTLS 的 profile 接。→ 全部 `unknown`。

### 3.14 C6 Bank — ISPB `31872495`

- 官方门户 `https://developers.c6bank.com.br/apis/pix` 返回 **403 + Cloudflare 4549 字节**（本次）。→ 访问失败。
- 适配器证据：prod `https://baas-api.c6bank.info/v2/pix`；sandbox `https://baas-api-sandbox.c6bank.info/v2/pix`；token `/v1/auth`；默认不发 scope。证据：`vippix/C6Bank.cs:25–34`。
- 仓库研究：`/v2/pix`、`PUT /webhook/{chave}`、OAuth2 + mTLS、C6 Empresas（`docs/research/bank-apis-incumbents.md`）。
- 回调字段/路径：`unknown`。

### 3.15 BTG Pactual — ISPB `30306294`

- 官方门户 `https://developer.btgpactual.com/portal/docpm#tag/PixCobV2.x` 返回 **404**（本次）。→ 访问失败。
- #76：BTG **要求 `v2.x`** 而不是 `v2`；这是路径/版本偏差。证据：`psp-list-76.txt:11,31`。
- 回调/认证/证书：`unknown`。

### 3.16 Stone — ISPB `16501555`

- `https://docs.openbank.stone.com.br/docs/referencia-da-api/pix/` **DNS 不存在**（本次 `curl: (6) Could not resolve host`）；`docs.stone.com.br` 是投资者文档站，不是开发者文档。→ 访问失败。
- #560 把 Stone 列为“API Pix proprietária”。证据：`issues/560.json`。
- 结论：没有公开 BCB webhook 证据；按专有 API 处理，全部 `unknown`。

### 3.17 Cora — ISPB `37880206`

- 官方：通知是 **POST 无 body**，全部在 header：`user-agent: Cora-Webhook`、`webhook-event-id`、`webhook-event-type`（`invoice.PAID`，触发器大写）、`webhook-resource-id`。证据：`cora-notif.md:46–55`。
- **语义**：薄事件，必须再查资源；`content-length: 0`。证据：`cora-notif.md:56–70`。
- **重试**：2xx 交付；`404/410` 永久失败不重试；其他错误/超时最多 3 次；`connectionTimeout` 默认 1000ms、`readTimeout` 2000ms；内网地址不投递；同一 URL 多 endpoint 只投最新。证据：`cora-notif.md:95–110`。
- **注册**：endpoint 级配置（不是 per-chave），触发器注册时小写、投递时大写。证据：`cora-notif.md:56–70`。
- **Pix 范围**：公开文档只有 QR Code 生成与“Notificações”（boleto/transferência/pagamento），**没有“已收 Pix”webhook**。→ 不能当 BCB webhook 用。

### 3.18 其余主要机构（无公开开发者入口或未找到 BCB webhook）

| 机构 | ISPB | 本次观察 |
|---|---|---|
| Nubank | `18236120` | `https://nubank.com.br/developers/` → 404（本次）。未找到公开 API Pix。 |
| Neon | `20855875` | `https://developer.neon.com.br/` DNS 失败（本次）。 |
| CloudWalk/InfinitePay | `18189547` | `https://developers.cloudwalk.com/` DNS 失败（本次）。 |
| Safra | `unknown` | `https://developers.safra.com.br/` DNS 失败（本次）。 |
| Agibank | `unknown` | `https://developers.agibank.com.br/` DNS 失败（本次）。 |
| BRB | `unknown` | `https://developers.brb.com.br/` DNS 失败（本次）。 |
| Original / Pagar.me / Woovi / AbacatePay | — | 未在本 lane 展开；`phpay` 有 Pagar.me/Woovi/AbacatePay 的 webhook 适配证据，可作为后续 lane 的起点。 |

## 4. 横向矩阵

| PSP | 注册 | 回调路径 | Envelope | 认证 | 重试 | 证书 |
|---|---|---|---|---|---|---|
| BB | `PUT /pix/v2/webhook/{chave}` | `/pix`（推定） | `{"pix":[]}`（推定） | mTLS + app key | unknown | 生产 |
| Itaú | `PUT …/webhook/{chave}`（早期 CNPJ） | `/pix`（适配器） | `{"pix":[]}`（推定） | mTLS + `x-itau-apikey` | unknown | 生产 |
| Bradesco | `PUT …/v2/webhook/{chave}` | `{url}/pix`（2020 明写） | `{"pix":[]}` + `pagador` | mTLS + OV/EV CN=URL | unknown | 双向 |
| Santander | `PUT …/webhook/{chave}` | unknown | unknown | mTLS + OAuth | unknown | 生产/预生产 |
| Sicoob | `PUT …/webhook/{chave}` | unknown | unknown | keycloak + e-CNPJ | unknown | 生产 |
| Sicredi | `PUT /webhook/{chave}` | `/pix`（推定） | `{"pix":[]}`（推定） | mTLS + OAuth | unknown | 双向 `.CER` |
| Inter | `PUT …/webhook/{chave}` | **精确 URL** | **裸数组** | mTLS | 4 次 20/30/60/120 min | `.crt`+`.key` |
| Efí | `PUT /v2/webhook/:chave` | `/pix`，`?ignorar=` 关闭 | `{"pix":[]}` 或 `{"devolucoes":[]}` | mTLS + URL HMAC/IP | 文档只列错误 | 链 `.crt` |
| PagBank | 订单 `notification_urls` | 精确 URL | 订单对象 | `x-authenticity-token` | unknown | 无 |
| Mercado Pago | 应用/支付 URL | 精确 URL | 薄事件 | `x-signature` HMAC | 特殊 topic 不重试 | 无 |
| Asaas | `POST /v3/webhooks` | 精确 URL | `{event,payment}` | `asaas-access-token` | 15 次失败暂停 | 无 |
| Banrisul | `PUT /webhook/{chave}` | `/pix` | `{"pix":[]}` | mTLS（Basic 或 form） | unknown | mTLS |
| Cora | endpoint 注册 | 精确 URL | **空 body + headers** | 无签名 | 3 次；404/410 不重试 | 无 |
| C6/BTG/Caixa/Stone | unknown | unknown | unknown | unknown | unknown | unknown |

## 5. Adapter 需求（可直接实现）

1. **路径匹配器**：对每条已注册 URL 接受三种变体——精确路径、`path + "/pix"`、`path + "/pix/"`；匹配时去掉 query，但保留 raw query 供 Efí 的 `?hmac=` 校验；不要 301/302（会丢 POST body）。
2. **连接级 profile**：每个 `(psp, account)` 存 `envelope_kind`、`path_suffix_mode`、`auth_mode`、`token_style`、`cert_kind`、`scope_mode`、`retry_hint`；不要从 payload 猜 PSP。
3. **Envelope 解码器**（至少 8 个）：`bcb`（`pix[]`）、`bcb_or_devolucoes`（Efí）、`bare_array`（Inter）、`order`（PagBank）、`thin_event`（MP/Asaas）、`header_only`（Cora）、`unknown`（存 raw + 202）。每个解码器输出统一的 `NormalizedPix[]`。
4. **字段归一化**：别名表 `endToEndId|e2edId|e2eId|end_to_end_id|endToEndIdentifier`；`txid|txId|tx_id`；`infoPagador|informacao.pagador`；`devolucoes` 数组或单对象；`pagador{cpf|cnpj|nome}` → `counterparty`；`valor` 字符串或数字。未知字段全部进 `raw`。
5. **金额策略**：按 profile 声明 `amount_unit = reais_string | reais_number | cents_integer`；BCB/Efí/Inter/Bradesco 用 reais 字符串；PagBank 用整数分；Asaas `value` 用数字雷亚尔；禁止全局猜“分”。
6. **时间策略**：接受 `…Z`、`…±HH:MM`、无时区（按 `America/Sao_Paulo` 解释并记录 `tz_assumed=true`）、空格分隔（Asaas `"2024-06-12 16:45:03"`）；保留原始字符串。
7. **标识策略**：优先 `endToEndId`；没有则用 `psp:resource_id` 合成稳定键（MP `data.id`、Asaas `payment.id`、PagBank `charges[].id`、Cora `webhook-resource-id`）；**绝不伪造 e2e**；同一 PSP 的 `txid` 只在 26–35 位字母数字时接受。
8. **认证插件**：
   - `mtls`：TLS 层校验客户端证书；按 PSP 配 trust store；Efí 的“无证书请求必须被拒”要在 TLS/反代层实现（`ssl_verify_client optional` + location 403），不能先 200 再 401。
   - `header_token`：常量时间比较 `asaas-access-token`。
   - `hmac_mp`：用 raw body 之外还要用 query 的 `data.id` + `x-request-id` + `ts` 计算；manifest 严格按文档。
   - `sha256_token_payload`：`sha256(token + "-" + raw_body)`；必须先读 raw bytes 再 JSON parse。
   - `url_hmac`：校验注册 URL 里的 `hmac` 参数（Efí）。
   - `none`：仅当 mTLS 已验证；否则拒绝。
9. **注册探活处理**：注册后 30 分钟内到来的、body 为空或只有 `{"status":200}` 的 POST 视为 probe：返回 200，写 `probe` 表，不入账；Efí 的 probe 可能发到不带 `/pix` 的 URL；Bradesco 沙箱 probe 用固定数据集，不能当真实收款。
10. **注册策略插件**：`bcb_put_chave`、`itau_cnpj`（早期）、`efi_put_chave`（`?ignorar=` 可选）、`pagbank_order_notification_urls`、`mp_app_or_payment_url`、`asaas_webhook_create`、`cora_endpoint_create`、`manual_email`（Bradesco 生产）。每个策略实现 `register()`, `verify()`, `unregister()`。
11. **ACK 语义**：入站一律快速 200（PagBank/MP 接受 200/201；Cora 只认 2xx；Asaas 只认 2xx）；处理异步化，目标 P99 < 1s（Cora `readTimeout` 默认 2s）。
12. **幂等**：键 `(psp, event_id)` 与 `(psp, e2e_id)` 双索引；`event_id` 来源：MP `id`、Asaas `id`、Cora `webhook-event-id`、PagBank `charges[].id`+`status`、Inter 无事件 id 时用 `hash(body)`；重复返回 200 并记 `duplicate`。
13. **批处理**：`pix[]` 可能含多条；逐条独立成功/失败；**不要**因一条坏数据 500 整批（BCB 允许多条，DREX 合约上限 1000）。
14. **退款**：`devolucoes` 可能是数组或单对象；只把 `DEVOLVIDO` 记为 out；`EM_PROCESSAMENTO`/`NAO_REALIZADO` 跳过；用 `rtrId` 做键；缺 `rtrId` 的坏元素单独 `rejected`，不影响父 Pix。
15. **Token 客户端**：支持 `basic_form`（Sicredi/Banrisul/Inter/Itaú）、`body_form`（Banrisul/Inter 的库实现）、`json`（Efí）、`query_grant`（Santander）、`keycloak_no_secret`（Sicoob 生产）、`fixed_token`（Sicoob 沙箱）；`expires_in` 统一按秒处理（Sicredi 文档写毫秒是笔误），80% 提前刷新；401 只重试一次。
16. **证书管理**：支持 P12、PEM `cert+key`、`.CER`+`.KEY`；每 PSP 独立 trust store；记录 `not_before/not_after`、CN、指纹；到期前 30 天告警；Bradesco 的 CN 必须是回调 URL，Itaú/Sicredi 要校验对端 CN。
17. **多账户/多 key**：`Account` → `keys[]`；一个 URL 可服务多 key（Efí 明说），但一个 key 只能一个 URL；路由优先用路径 token，其次 `chave`，都无则用“最近注册的 key”并记 `routing_inferred=true`。
18. **ISPB 不写死**：Sicredi 账户在 cooperadas、Sicoob 账户在 singulares；用 `key → account` 映射，不要用银行总部 ISPB 推断。
19. **未知兜底**：未知 envelope/字段/PSP → 存 raw、返回 200、标 `needs_review`；绝不让新 PSP 的第一次通知丢失。
20. **可观测性**：日志记录 `psp`、`path_variant`、`envelope_kind`、`item_count`、`auth_mode`、`ack_code`、`parse_ms`；指标 `unknown_envelope_total`、`unknown_field_total`、`duplicate_total`、`probe_total`。
21. **安全**：URL 里的 ingest token 只作第二因子；mTLS 身份与 PSP profile 绑定；`chave` 若存在必须属于该账户的 key 集合（不匹配记 `key_mismatch` 但仍存 raw）；请求体上限与 JSON 深度限制。
22. **测试夹具**：为每个 PSP 保存一份真实/文档样例（本文第 3 节的 JSON 片段）+ 一个“最小合法”样例 + 一个“缺字段”样例；用表驱动测试覆盖 8 种 envelope 与 5 种认证。

## 6. 访问失败与不可得（本次实测）

| URL | 结果 |
|---|---|
| `https://www.bb.com.br/site/developers/api-pix/` | curl 403；headless 只渲染壳，无字段级文档 |
| `https://apoio.developers.bb.com.br/referency/post/bb/apis/api-pix/v2` | curl 403；headless 只渲染导航 |
| `https://devportal.itau.com.br/nossas-apis/itau-ep9-gtw-pix-recebimentos-ext-v2` | 404 |
| `https://developer.itau.com.br/docs/ca-cert.zip` | TLS handshake failure（curl exit 35） |
| `https://developer.santander.com.br/blog/generation-qrcode-webhook` | 200 但 10,454 B CSP 壳，无正文 |
| `https://developers.sicoob.com.br/portal/` | SPA；`/portal-developers/v2/apis` 401 |
| `https://developers.inter.co/docs/webhooks/callback-webhook` | 200 但 85,148 B SPA 壳（所有子页同壳） |
| `https://developers.c6bank.com.br/apis/pix` | 403 Cloudflare |
| `https://developer.btgpactual.com/portal/docpm#tag/PixCobV2.x` | 404 |
| `https://docs.openbank.stone.com.br/docs/referencia-da-api/pix/` | DNS NXDOMAIN |
| `https://www.caixa.gov.br/.../api-pix-automatico-manual-tecnico.pdf` | 50 次重定向后失败 |
| `https://nubank.com.br/developers/` | 404 |
| `https://developer.neon.com.br/`, `https://developers.cloudwalk.com/`, `https://developers.safra.com.br/`, `https://developers.agibank.com.br/`, `https://developers.brb.com.br/` | DNS 失败 |
| `https://www.bb.com.br/site/developers/api-pix/`（reader） | 只得到营销页，无 OpenAPI |

## 7. 多 PSP 适配器证据（第三方，但把差异写成了代码）

- **`phpay-io/phpay`**（PHP，10 个 gateway）：`docs/webhooks.md` 用一张表把认证差异写死——Asaas header token、PagBank SHA-256、MP HMAC、Woovi RSA、AbacatePay query secret；并明确 Efí/Inter 只靠 mTLS，`webhookSignature()` 对它们抛 `NotImplementedException`。`docs/webhooks.md:47–60`。同一文件记录 Inter 裸数组、`devolucoes` 对象、PagBank 订单、MP 薄事件（`docs/webhooks.md:126–148`）。`docs/inter.md:153–215` 是 Inter 两个偏差的详细论证，并给出 20/30/60/120 分钟重试与 `retryCallbacks`。
- **`leandrovip/Vip.Pix`**（C#，17 个 PSP）：`src/Vip.Pix/Enums/TipoPsp.cs` 列出 Inter、Banrisul、Sicredi、Cielo、Efí、C6、QQPag、Ailos、BB、Sicoob、Santander、Bradesco、Itaú、Caixa、PagSeguro、CrediSIS、Mercado Pago；每个 `Psp/Bancos/*Psp.cs` 覆写 host/token/证书/头：
  - BB `x-bb-portal-devx-cnpj-parceiro`、`gw-dev-app-key`（2.7）；
  - Banrisul 凭据放 form body；
  - Bradesco 两代 token；
  - Itaú `x-itau-apikey` + `x-sandbox-token`；
  - Santander `grant_type` 在 query；
  - Sicoob Keycloak 无 secret + 沙箱固定 token；
  - Sicredi v3 与 v2 混用。
- **`sistem-atc/bank-sdk`**（PHP，多银行）：`config/banks.php` 把 Bradesco 的 `open_api` 与 `pix` 两套 OAuth 分开（`/auth/server-mtls/v2/token` body 凭据 vs `/v2/oauth/token` Basic），并注明 Itaú 的 Pix host 独立、证书动态签发。`src/Banks/Itau/Endpoints/RecebimentosPix/WebhookMethods.php` 注释明确 Itaú 追加 `/pix`。

## 8. 未验证（不得当事实使用）

1. BB 的 webhook 路径后缀、envelope、字段名；`gw-dev-app-key` 与 `X-Developer-Application-Key` 哪个是当前生产要求。
2. Itaú 真实回调 body；`/webhook`（无 chave）与 `/webhook/{chave}` 的差异；2026 年是否仍接受 CNPJ 作为 path；`oauthd.itau` 是否是公开 token host。
3. Bradesco 1.1.1 是否仍追加 `/pix`（文档只写 POST）；`pagador` 是否真的始终发送；`e2edId`/`tx_id` 是否仍出现在生产。
4. Santander 的回调路径、envelope、证书链（本次原文不可读）；`/sandbox` 与 `-h` 的现行状态。
5. Sicoob 的“额外参数”名称；生产 token 无 `client_secret` 是否普遍；回调样例。
6. Sicredi 的回调样例；`expires_in` 单位；总部 ISPB 与 cooperada ISPB 的映射规则。
7. Inter 的官方文档原文（SPA 不可读）；`GET /webhook` 是否真的不存在；`devolucoes` 对象是否仍是当前行为。
8. Efí 的测试通知 body 具体形状；`?ignorar=` 是否仍被支持；`201` 是否仍是注册成功码。
9. PagBank 的 BCB API Pix（非 Orders）是否仍可用、其 webhook 是否 `{"pix":[]}`。
10. Mercado Pago 的一般重试次数/退避；Pix 支付是否在任何字段暴露 e2e（当前文档没有）。
11. Asaas 的重试间隔/退避；`pixTransaction` 是否能映射到 e2e。
12. Caixa 是否对客户开放 `GET /pix`/`/webhook/{chave}`；`apikey` 与 mTLS 的实际组合。
13. C6/BTG/Stone 的回调路径、envelope、证书；BTG 的 `v2.x` 具体路径。
14. Banrisul 的 token 凭据位置（Basic vs form）与银行主体 ISPB。
15. Cora 是否有“已收 Pix”webhook（公开文档只有 boleto/transferência/pagamento）。
16. 任何 PSP 的 `//pix` 规范化行为（仓库已列为未确认，本次无新证据）。
17. 每个 PSP 的 `pix[]` 批量上限，以及是否真的会一次发多笔（规范只说 “one or more”；DREX 合约上限 1000）。

## 9. 工具与安装

本次未安装或升级任何工具。使用系统已有的 `curl`、`jq`、`pdftotext`、`gh`、`python3`。
