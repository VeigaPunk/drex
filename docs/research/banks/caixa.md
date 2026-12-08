# Caixa Econômica Federal — DREX 兼容性侦察

- 侦察日期：2026-12-07（本机时区 America/Sao_Paulo；HTTP 头显示 UTC 2026-12-08 01:48）
- 范围：Caixa Econômica Federal（CEF，ISPB `00360305`）的 Pix 接收 API、发送路径、流水、收据、Open Finance、成本与接入摩擦。
- 方法：只读仓库；优先读 Caixa 官方产品页、PDF 手册、BCB `bacen/pix-api`、Open Finance Brasil 官方目录与聚合器官方文档；第三方材料单独标注。
- 重要更正：早期研究查的是 `developers.caixa.gov.br`（NXDOMAIN）。官方 Open Finance 目录给出的开发者门户是 **`desenvolvedores.caixa.gov.br`**；该域名在 2026-12-07 解析到 Azion，但返回 **HTTP 504 / Azion Default error page**，无法读取内容（`https://desenvolvedores.caixa.gov.br/`）。因此“没有可用的自助开发者门户”这一结论仍成立，但原因是门户不可用，而不是域名不存在。

## 0. 五条结论

1. **Caixa 确实有 API Pix，但它以“Convênio Pix Automático / Pix com API”形式卖给 PJ/Governo，个人（PF）没有自助或公开路径。** 官方手册明确写“A API do Pix Automático da Caixa segue os endpoints e parâmetros definidos pelo BACEN”，并在技术文档的 §17.2 把 `Pix` 标为 `Sim`、`Webhook` 标为 `Apenas para a Jornada 3 de autorização`、`WebhookRec`/`WebhookCobR` 标为 `Sim`。([manual v3.0](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf), [documento técnico v1.0.3](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/documento-tecnico-convenio-pix-automatico.pdf))
2. **早期“webhook 只出现在错误目录”的说法需要修正：** 在 `documento-tecnico-convenio-pix-automatico.pdf` v1.0.3（2025-12-15）里，`Webhook` 既出现在 §17.2 的必选功能表（`Webhook Apenas para a Jornada 3 de autorização`、`WebhookRec Sim`、`WebhookCobR Sim`），也出现在 §17.3 的错误目录（`PUT/GET/DELETE /webhook/{chave}`、`GET /webhook`、`webhook.webhookUrl`）。但当前 v3.0 的 API 手册正文只写“通过 Webhook 获得状态/清算通知”，没有给出注册、认证、重试或 payload 示例。([documento técnico v1.0.3](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/documento-tecnico-convenio-pix-automatico.pdf), [manual v3.0](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf))
3. **已收 Pix 的列表端点 `GET /pix` 存在，但 Caixa 只通过技术文档/错误目录间接确认；** 当前 v3.0 手册没有展开它。BCB 规范没有规定最大查询窗口或保留期，Caixa 也没有另写限制；因此 DREX 必须按 24 小时切片轮询并自己保存水位，不能假设能一次拉多年。([documento técnico v1.0.3](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/documento-tecnico-convenio-pix-automatico.pdf), [BCB openapi](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml))
4. **Caixa 没有公开的“银行直连”发送 Pix API，也没有公开的直连 REST 流水 API。** 唯一能拿到 outgoing E2E 的发送路径是 Open Finance `payments-pix`（`POST /pix/payments`，响应含 `endToEndId`），但它只对持牌 ITP 开放，不对账户持有人/DREX 直接开放；银行侧付款仍以 CNAB 240 文件为主。流水侧官方产品是 `Extrato Eletrônico` CNAB 240，或走 Open Finance；Open Finance 的 **Accounts** 交易行没有 `endToEndId`，只有机构自己的 `transactionId`。([Pagamento a Fornecedor](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/pagamentos/fornecedor/Paginas/default.aspx), [Extrato Eletrônico](https://www.caixa.gov.br/empresa/extrato-eletronico/Paginas/default.aspx), [OF 字典](https://raw.githubusercontent.com/OpenBanking-Brasil/openapi/main/dictionary/accountsGetAccountsAccountIdTransactions_v2.5.0.csv), [OF Payments 4.0.0 OAS](https://raw.githubusercontent.com/OpenBanking-Brasil/openapi/main/swagger-apis/payments/4.0.0.yml))
5. **对 DREX 最现实的路径：** 个人账户用“收据解析（PDF 文本层/OCR）+ Open Finance 聚合器补全流水”；企业账户用“经理/ agency 签 Convênio Pix com API → OAuth2 + `apikey` → `GET /pix` 轮询 + webhook 收 incoming”，outgoing 仍靠收据/OF，流水靠 CNAB 240/OF。([manual v3.0](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf), [Pluggy coverage](https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage))

## 1. Identity

| 项目 | 值 | 来源 |
|---|---|---|
| 官方名称 | `CAIXA ECONOMICA FEDERAL` | 仓库 `server/data/participants.json`；Open Finance 目录 `OrganisationName`（`https://data.directory.openbankingbrasil.org.br/participants`） |
| ISPB | `00360305` | `participants.json`；OF 目录 `RegistrationId: "00360305"` |
| CNPJ | `00.360.305/0001-04`（目录 `RegistrationNumber: "00360305000104"`） | OF 目录 |
| 客户群 | 个人（PF）与企业（PJ），并服务政府（Governo） | OF FAQ 同时写“Para clientes Pessoa Física”和“Para clientes Pessoa Jurídica”（`https://www.caixa.gov.br/open-finance/perguntas-frequentes/Paginas/default.aspx`）；Pix PJ 页面（`https://www.caixa.gov.br/pix/para-sua-empresa/Paginas/default.aspx`）；Gerenciador Governo（`https://gerenciador.caixa.gov.br/governo/`） |
| 数字子品牌 | `CAIXA Tem` 是 Caixa 的个人数字账户产品，不是独立法人；聚合器把它单列为 connector。它是否单独使用 ISPB `00360305`，公开页面没有逐字确认 | OF 目录；Pluggy coverage 把 `Caixa Tem` 列为 Pessoal；Klavi 把 `CAIXA Tem` 列为 connector code `1104`（`https://docs.klavi.ai/connect/participant-institutions`） |

**结论：** 账户持有人实际打交道的存款机构就是 `CAIXA ECONOMICA FEDERAL`（ISPB `00360305`）。`CAIXA Tem`、`CAIXA - clientes sem conta` 是同一集团下的产品/连接器名称，不是另一个可用于 Pix 收款 API 的 ISPB。个人与企业两个 segment 都成立；政府是 PJ 里的特殊合同群。

## 2. Banco Central API Pix（接收侧）

### 2.1 是否提供、给谁

**提供，但只对 PJ/Governo，且必须签 Convênio。** 官方产品页把 Pix Automático 定义为“ideal para clientes Pessoa Jurídica”；技术文档写“O Convênio Pix Automático CAIXA é um serviço de recebimento que a CAIXA disponibiliza para contratação por Empresa ou Governo”；FAQ 更直接：“Recebedor deve ser obrigatoriamente PJ”。([Pix Automático](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Paginas/default.aspx), [documento técnico v1.0.3](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/documento-tecnico-convenio-pix-automatico.pdf), [FAQ](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/FAQ_Convenio_Pix_Automatico.pdf))

产品边界要分清：

- 公开的主产品是 **API Pix Automático**。它的端点在手册 §4 列出：`POST /rec`、`GET /rec/{idRec}`、`POST /solicrec`、`GET /solicrec/{idSolicRec}`、`POST /cob`、`GET /cob`、`PUT /cobv/{txid}`、`GET /cobv/{txid}`、`POST /cobr`、`GET /cobr`、`POST /locrec`。([manual v3.0](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf))
- 同一份技术文档的 §17.2 又写“A API Pix  busca respeitar SemVer”并把 `Cob`、`CobV`、`Pix`、`PayloadLocation`、`PayloadLocationRec`、`CobPayload`、`Webhook`、`WebhookRec`、`WebhookCobR`、`Rec`、`CobR`、`SolicRec`、`RecPayload` 列为 Pix Automático 的必选 tag；其中 `Cob` 只用于 Jornada 3、`CobV` 只用于 Jornada 4、`Webhook` 只用于 Jornada 3，`Pix`/`WebhookRec`/`WebhookCobR` 为 `Sim`。也就是说，底层就是 BCB API Pix 的实现，只是以 Pix Automático 合同交付。([documento técnico v1.0.3](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/documento-tecnico-convenio-pix-automatico.pdf))
- 第三方 Integre 的接入指南把 Caixa 的入口描述为“向经理申请 **convênio de Pix com API**”，并明确提醒“A Caixa não tem um botão para a empresa gerar esses dados sozinha: sem o gerente, não há como liberar. O manual que a Caixa publica é o do «Convênio Pix Automático».”这条不是官方来源，但和官方手册的合同路径一致。([Integre](https://integreerp.com/ajuda/pix-pela-caixa-no-caixa))

**因此：** `api_pix.offered = yes`，`who = company`（PJ/Governo）。个人账户没有公开 API Pix；MEI/EI 虽然享受 Pix 费率豁免，但是否能开 API 仍取决于经理/合同，官方没有单独承诺（见 Unverified）。

### 2.2 客户如何拿到凭证（portal、合同、internet banking）

Caixa 没有可用的自助开发者门户，也没有“internet banking 里一键生成 client_id”的公开步骤。官方手册的流程是：

1. **签合同**：`A contratação pode ser de forma digital, no Gerenciador CAIXA; ou na Agência da CAIXA.`（技术文档 §6）
2. **向经理要凭证**：`O usuário recebedor deve acionar a CAIXA, por meio do seu gerente de relacionamento, para obter a APIKey, o client id e o client secret.`（manual §1.2.5）
3. **agency 内部开单**：`A Agência/PA/AGE/AG deve encaminhar solicitação de geração de ClientID para a GESAT, via sistema https://servicos.caixa, categorizando como “Manuais Normativos > CO512”.` 请求里要写 CNPJ 和已注册的 convênio 号；`A GESAT encaminha semanalmente a relação de clientes à TI para geração do ClientID.`；`O ClientID é enviado diretamente ao e-mail cadastrado do contratante.`（manual §2.3.1.1）
4. **每个请求带 `apikey`**：`A API Key é uma credencial fornecida pela CAIXA ... deve ser informada no cabeçalho (header) de cada requisição, utilizando o nome do header exatamente como apikey`（manual §2.3.1.1）。
5. **OAuth2 token**：`grant_type=client_credentials`，token endpoint 见 §2.3；拿到 JWT 后放 `Authorization: Bearer {token}`。([manual v3.0](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf))

**门户现状：** `desenvolvedores.caixa.gov.br` 是 OF 目录登记的 `DeveloperPortalUri`，2026-12-07 返回 Azion 504；`developers.caixa.gov.br` 无 DNS。ACBr 论坛 2024-12 的帖子也记录：登录后只有空白页，后来链接“nem existe mais”，建议找经理。([OF 目录](https://data.directory.openbankingbrasil.org.br/participants), [ACBr](https://www.projetoacbr.com.br/forum/topic/80862-api-cef/), [BCB issue #551](https://github.com/bacen/pix-api/issues/551))

**结论：** 没有 portal 自助注册，没有 internet banking 自助发凭证；只有“合同/经理 → GESAT CO512 → 邮件收 ClientID”的线下/半线下流程。第三方 Integre 说“Client ID 通常发到签约人邮箱”，与手册一致。([Integre](https://integreerp.com/ajuda/pix-pela-caixa-no-caixa))

### 2.3 OAuth scopes、证书、sandbox

| 项目 | 官方说法 | 判断 |
|---|---|---|
| OAuth 流程 | OpenID Connect + OAuth 2.0；`client_credentials`；也支持 `authorization_code` | 已确认。([manual §1–2](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf)) |
| Scopes | 手册只说 `Identifique, na descrição do Swagger da API, o scope necessário para acesso ao recurso.`，没有列 scope 名称 | **unknown**；不能假设是 BCB 的 `cob.read`/`pix.read`/`webhook.write` |
| Token 有效期 | §1.2.8 写 access token **15 min**、refresh token **30 min**、session 最长 **24 h**；§2.3.3 又说 token “geralmente em 1 hora” | 文档自相矛盾；工程上按 15 min 缓存并提前刷新 |
| `apikey` | header 名精确为 `apikey`，每个请求都要带 | 已确认 |
| mTLS / 客户端证书 | 手册没有 mTLS 章节；安全测试清单只写 `Certificados válidos`。第三方 Integre 说“问经理是否要证书：A1 da empresa 或银行给的 .crt/.key”，并说“O banco não pediu certificado”也是选项。CodeSpar 的 alpha MCP 声称 Caixa 强制 mTLS，但它自己标注路径是猜的 | **unknown / 文档冲突**；不要把 mTLS 当已确认，也不要在代码里写死“无证书” |
| Sandbox | 手册 §2.1 明确提供 SandBox；auth host `https://logindes.caixa.gov.br/auth/realms/internet/protocol/openid-connect/token`；API base `https://api.caixa.gov.br:8443/sandbox/servicos-bancarios/requisicoes/pix-automatico`。手册另一处示例写 `https://sandbox.caixa.gov.br/pix-automatico/v1/`，但该主机在 2026-12-07 无 DNS | sandbox 存在，但端点写法不一致；以合同/经理给的地址为准 |
| Production | auth `https://loginservicos.caixa.gov.br/auth/realms/internet/protocol/openid-connect/token`；API base `https://api.caixa.gov.br:8443/servicos-bancarios/requisicoes/pix-automatico` | 已确认（手册 §2.3.2/§4） |

补充：手册禁止“processos BATCH de rajada”，禁止“listagem de registros da base sem o consentimento do usuário final”，并建议设置 `http_user_agent`，避免被 anti-bot 拦截。([manual §1.2.8](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf))

### 2.4 Webhook：注册、认证、重试

**是否提供：是。** 官方技术文档写 `STATUS ... para API via Webhook`；手册 §2.4 写 `É necessário configurar webhooks para receber notificações de liquidação em tempo real.`；§17.2 把 `Webhook` 列为 Pix Automático 的必选功能（限 `Jornada 3`），`WebhookRec`/`WebhookCobR` 为 `Sim`。([documento técnico v1.0.3](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/documento-tecnico-convenio-pix-automatico.pdf), [manual v3.0](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf))

**注册方式：** Caixa 没有在正文写“打开某个门户勾选 webhook”。可确认的只有 BCB 标准端点和错误目录：

- `PUT /webhook/{chave}`：错误类型 `WebhookOperacaoInvalida`，违规包括 `{chave} não corresponde a uma chave DICT válida`、`não corresponde a uma chave DICT pertencente a este usuário recebedor`、`Campo webhook.webhookUrl não respeita o schema`。
- `GET /webhook/{chave}`、`DELETE /webhook/{chave}`、`GET /webhook`：`WebhookNaoEncontrado` / `WebhookConsultaInvalida`。
- `PUT /webhookrec`、`PUT /webhookcobr`：Pix Automático 的 recurrence/cobrança recorrente 通知。

来源：技术文档 §17.3 错误目录（`https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/documento-tecnico-convenio-pix-automatico.pdf`）。BCB 标准定义 `webhookUrl` 为字符串 URI，`PUT /webhook/{chave}` 设置回调，`GET` 查询，`DELETE` 删除（`https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml`）。

**回调认证：** **unknown。** 官方手册没有写 Caixa 在回调时出示什么：

- 没有写 mTLS 的 CA、证书 profile、SAN 或轮换；
- 没有写 `Authorization`、`apikey`、HMAC、签名头或 IP allowlist；
- `apikey` 是“调用 Caixa API 时”的 header，不等于回调时的认证。

BCB 2.10.0 的 OAS 在 callback 描述里写：`Este serviço está protegido por uma camada de autenticação mTLS.`（“此服务由 mTLS 认证层保护”），并把细节指向《Manual de padrões para iniciação do Pix》。Caixa 声明“segue os endpoints e parâmetros definidos pelo BACEN”，但没有在自己的手册里重复 mTLS 的 CA/证书要求。因此：**标准层面是 mTLS，Caixa 层面未确认**。第三方 Integre 只谈“API 连接是否要证书”，没有谈回调。([BCB openapi 2.10.0](https://raw.githubusercontent.com/bacen/pix-api/2.10.0/openapi.yaml), [BCB openapi master](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml), [Integre](https://integreerp.com/ajuda/pix-pela-caixa-no-caixa))

**回调路径后缀：** BCB 2.10.0/2.11 把 callback 定义成 `{$request.body#/webhookUrl}/pix`，即 PSP 向 `webhookUrl` **追加 `/pix`** 后 POST。也就是说：

- 如果注册 `webhookUrl = https://host/v1/hooks/<ingest_token>`，Caixa（若严格跟随 BACEN）会 POST 到 `https://host/v1/hooks/<ingest_token>/pix`；
- DREX 现有合同正好是 `POST /v1/hooks/{ingest_token}/pix`，所以 **DREX 的 `webhook_url` 应注册为不带 `/pix` 的 base，回调路径自然对齐**；不要把 DREX 的完整 `/pix` 路径再写进 `webhookUrl`，否则会变成 `/pix/pix`。
- 如果 Caixa 实际不追加 `/pix`（未验证），则需要在反向代理同时接受带/不带 `/pix` 的路径。([BCB openapi 2.10.0](https://raw.githubusercontent.com/bacen/pix-api/2.10.0/openapi.yaml), [DREX 合同](https://github.com/VeigaPunk/drex/blob/main/docs/CONTRACT.md))

**重试：** **unknown。** BCB OAS 明确把 webhook 的 SLA 留给每个 PSP，没有规定重试次数、退避、顺序、去重键或签名；Caixa 也没有补写。工程上只能把 webhook 当“低延迟通知”，事实源仍是 `GET /pix`。([BCB openapi](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml))

### 2.5 回调 body 与偏差

**Caixa 的明确声明是“follows BACEN”。** 手册 §4 原文：`A API do Pix Automático da Caixa segue os endpoints e os parâmetros definidos pelo BACEN`。技术文档 §17.1 也写 `FONTE: GITHUB BACEN (2.8.1) e MANUAL DE PADRÕES PARA INICIAÇÃO DO PIX`。([manual v3.0](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf), [documento técnico v1.0.3](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/documento-tecnico-convenio-pix-automatico.pdf))

BCB 标准 body 是：

```json
{"pix":[{"endToEndId":"E…","valor":"…","horario":"…","txid":"…","chave":"…","infoPagador":"…","devolucoes":[...]}]}
```

字段以 BCB `Pix` schema 为准：`endToEndId`、`txid`、`valor`、`horario`、`infoPagador`、`chave`、`devolucoes`；`devolucoes[]` 有 `id`、`rtrId`、`valor`、`horario`、`status`。([BCB openapi](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml))

**已记录的偏差：无。** Caixa 没有改名、没有换 envelope、没有换 path suffix；它明确说跟随 BACEN。**但这只是文档声明，生产 payload 没有公开样例**，所以实际是否有额外字段/大小写差异仍属未验证。`payload_deviations` 在 JSON 里留空数组。

**一个必须注意的 BCB 行为（不是 Caixa 偏差）：** `Somente Pix associados a um txid serão informados via a funcionalidade webhook.` 也就是说，没有 `txid` 的普通收款不会触发 `/webhook`，只能靠 `GET /pix` 轮询。([documento técnico v1.0.3 §17.2](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/documento-tecnico-convenio-pix-automatico.pdf))

### 2.6 已收 Pix 列表 `GET /pix`

**存在，但只在技术文档/错误目录里被确认，当前 v3.0 手册没有展开。**

- §17.2 的必选功能表写 `Pix Sim`。
- §17.3 的错误目录写 `PixNaoEncontrado` → `GET /pix/{e2eid}`；`PixDevolucaoNaoEncontrada` → `GET /pix/{e2eid}/devolucao/{id}`；`PixConsultaInvalida` → `GET /pix`。
- 违规项包括 `fim` 早于 `inicio`、`cpf` 与 `cnpj` 同时给、分页为负等。

来源：`https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/documento-tecnico-convenio-pix-automatico.pdf`（§17.2–17.3）。

**查询参数（BCB 标准）：** `inicio`、`fim`（必填，RFC 3339）、`txid`、`txIdPresente`、`devolucaoPresente`、`finalidadeMED`、`cpf`、`cnpj`、`paginacao.paginaAtual`、`paginacao.itensPorPagina`（1–1000，默认 100）。响应 `{parametros, pix:[...]}`。([BCB openapi](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml))

**最大窗口 / 保留期：** BCB 规范**没有规定** `GET /pix` 的最大时间窗口，也没有规定保留期；官方示例用 24 小时窗口，但那只是示例。Caixa 也没有另写限制。**因此 Caixa 侧的最大窗口和保留期都是 unknown；DREX 应按 24 小时切片、持久化水位，不能假设一次能拉多年。**([BCB openapi](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml))

**解析注意：** BCB 2.10.0/2.11 的 `PixConsultados.required` 写成 `["parametros","cobs"]`，但实际属性名是 `pix`，官方示例也用 `pix`。严格按 `required` 校验会把合法响应判错；DREX 应以 `pix` 为准。([BCB openapi 2.10.0](https://raw.githubusercontent.com/bacen/pix-api/2.10.0/openapi.yaml))

**退款窗口：** Caixa 技术文档在 devolução 错误项里写 `A presente requisição de devolução viola a janela de tempo permitida para solicitações de devoluções de um pix (hoje estabelecida como 90 dias desde a data de liquidação original do pix).` 也就是说，对已收 Pix 发起退款只有 **90 天** 窗口；这不是 `GET /pix` 的保留期，但会影响 DREX 的 `refund` 同步逻辑。([documento técnico v1.0.3 §17.3](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/documento-tecnico-convenio-pix-automatico.pdf))

**是否只返回该 convênio 的收款：** unknown。BCB 的 `GET /pix` 是“Consultar Pix recebidos”，按 recebedor 的账户/凭证范围；Caixa 没有说明 convênio 是否会过滤到某个 chave/txid 集合。见 Unverified。

## 3. 账户持有人发出的 Pix

**没有公开的“银行直连”发送 Pix API；但 Open Finance 的支付发起 API 可以创建一笔从 Caixa 账户扣款的 Pix，并在响应里返回 `endToEndId`——只对持牌 ITP 开放，不对账户持有人/DREX 直接开放。**

证据分两层：

**（A）Caixa 自己的 API 是 recebedor-only。** 手册只列接收侧端点：`/rec`、`/solicrec`、`/cob`、`/cobv`、`/cobr`、`/locrec`；没有 `POST /pix`、没有“enviar Pix”、没有“consultar Pix enviados”。BCB API Pix 本身也是 **PSP recebedor** 的 API：`GET /pix` 是“Consultar Pix recebidos”，唯一资金流出操作是 `PUT /pix/{e2eid}/devolucao/{id}`（对已收 Pix 退款），不是一般付款。([manual v3.0](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf), [BCB openapi](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml))

**（B）Caixa 作为 Open Finance 账户持有方，暴露 Payments API v5。** OF 目录里 Caixa 的 `ApiResources` 有：

- `payments-consents` v5.0.0 → `https://api.openbanking.caixa.gov.br/open-banking/payments/v5/consents`
- `payments-pix` v5.0.0 → `https://api.openbanking.caixa.gov.br/open-banking/payments/v5/pix/payments`
- `payments-pix-recurring-payments` v2.2.1 / `payments-recurring-consents` v2.2.1 → Automatic Payments 端点

来源：`https://data.directory.openbankingbrasil.org.br/participants`（Caixa 的 `AuthorisationServers[].ApiResources[]`）。

OF Payments API 的 `POST /pix/payments` 创建支付发起，`GET /pix/payments/{paymentId}` 查状态；响应 schema（`ResponseCreatePixPayment` / `ResponsePatchPixPaymentData`）把 `endToEndId` 列为 required，并同时有 `paymentId`、`consentId`、`status`、`creditorAccount`、`debtorAccount`、`cnpjInitiator`。也就是说，**持牌 ITP 通过这个 API 发起的 Pix，可以拿到 E2E**。OF Payments 的 consent 结构同时覆盖 PF（`loggedUser`）和 PJ（`businessEntity`），所以账户层面 `who = both`；但调用方必须是持牌 ITP。([OF Payments 4.0.0 OAS](https://raw.githubusercontent.com/OpenBanking-Brasil/openapi/main/swagger-apis/payments/4.0.0.yml))

**限制：**

- 只有 **持牌 ITP** 能调用；DREX 不是 Open Finance 参与者/ITP，不能直接用。([Caixa OF FAQ](https://www.caixa.gov.br/open-finance/perguntas-frequentes/Paginas/default.aspx), [DREX 合同](https://github.com/VeigaPunk/drex/blob/main/docs/CONTRACT.md))
- 它只覆盖“通过该 ITP/该 consent 发起的支付”，**不是**账户在 App/Internet Banking 里已经发出的历史 Pix 列表；没有 `GET /pix/payments` 列表端点，只有按 `paymentId` 查。([OF Payments 4.0.0 OAS](https://raw.githubusercontent.com/OpenBanking-Brasil/openapi/main/swagger-apis/payments/4.0.0.yml))
- 没有文档化的 webhook；状态靠 `GET /pix/payments/{paymentId}` 轮询。

**能不能列历史 outgoing Pix？** 不能；Caixa 的 `GET /pix` 只列 received，OF Payments 只列该 ITP 发起的支付。**能不能按 id 查一笔 outgoing？** 只有 OF Payments 的 `paymentId`（ITP 自己的 id），不是银行 App 的历史 id。**结论：** `sent_pix.api = yes`（仅 Open Finance payment initiation，持牌 ITP），`carries_e2e = yes`，`can_list_history = no`，`webhook = no`，`who = both`。如果 DREX 只做历史聚合，outgoing 仍只能从收据、OF Accounts 的 `transactionId`（不保证是 E2E）或对账文件里尝试提取，放进 `unconfirmed`，不要伪造 E2E。([OF 字典](https://raw.githubusercontent.com/OpenBanking-Brasil/openapi/main/dictionary/accountsGetAccountsAccountIdTransactions_v2.5.0.csv))

## 4. Statement（extrato）API

**没有找到 Caixa 直连的公开 REST/JSON 流水 API。**（Open Finance 的 Accounts API 是另一条“API 流水”路径，见 §6；本节问的是 Caixa 自己给账户持有人的直连 API。）官方给账户持有人的流水产品是 **Extrato Eletrônico**：

- `O Extrato Eletrônico é um serviço para acompanhar saldos e lançamentos de crédito e débito nas contas da sua empresa. As informações estão disponíveis de forma digital por meio do Intercâmbio Eletrônico de Arquivos, no padrão FEBRABAN CNAB 240.` 查询周期可日/周/双周/月，按合同。([Extrato Eletrônico](https://www.caixa.gov.br/empresa/extrato-eletronico/Paginas/default.aspx))
- CNAB 240 的官方 leiaute（`38.185 v005 micro`，2022-05）是通用账户流水，**没有 `endToEndId`、没有 Pix 专用字段**；字段只到客户/账户、互补记录、金额、历史等。([CNAB 240 PDF](https://www.caixa.gov.br/Downloads/extrato-eletronico-conciliacao-bancaria/Manual_de_Leiaute_CNAB_240_Extrato_Eletronico_Para_Conciliacao_Bancaria.pdf))
- 仓库 `docs/CONNECTORS.md` 的结论也一致：CNAB 240 Segment E 只有 Pix 分类码（`120`、`209`、`223`）和自由文本，没有结构化 E2E；但这是仓库内部结论，不是银行来源。

**是否存在合同后的 REST 流水 API？** 开发者门户 `desenvolvedores.caixa.gov.br` 由 OF 目录登记；当前 504，无法确认里面是否有 “Extrato” 产品。第三方 CodeSpar 的 alpha MCP 声称有 `get_statement`，但它自己在 README 写“endpoint paths are best-guesses ... every unverified path is flagged TODO(verify)”，不能当证据。([CodeSpar](https://www.npmjs.com/package/@codespar/mcp-caixa))

**每行是否带 E2E、对手方姓名、文档、银行？** 公开的 CNAB 240 没有 E2E；对手方字段取决于 Segment E 的具体版本，不能保证有姓名/CPF/CNPJ/ISPB。Open Finance 的 Accounts API 有 `partieCnpjCpf`、`codeISPB`，但**没有** `endToEndId`、`partieName`、`txid`、`rtrId`；`transactionId` 是机构交易标识，不保证是 E2E。([OF 字典](https://raw.githubusercontent.com/OpenBanking-Brasil/openapi/main/dictionary/accountsGetAccountsAccountIdTransactions_v2.5.0.csv), [OF 指引](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096252/Orienta+es+-+DC+Contas))

**因此：** `statement_api.offered = unknown`（没有公开 REST API；合同后是否存在未确认），`carries_e2e = unknown`，`carries_counterparty = unknown`，`who = unknown`。如果只看公开材料，答案更接近“没有 REST 流水 API，只有 CNAB 240/Open Finance”；但为了不把“未公开”说成“绝对没有”，JSON 用 `unknown`，MD 明确写“no public API found”。

## 5. Receipts（comprovantes）

### 5.1 分享形式

Caixa 至少有两种真实版式：

| 渠道 | 形式 | 证据 |
|---|---|---|
| Gerenciador CAIXA | **有文本层的 PDF**；可复制文本 | 真实样本：third-party upload (URL withheld)；仓库 `docs/research/receipt-layouts.md` §2.5.1 记录 `source level: copied` |
| App CAIXA | **图片型 PDF**（pdfmake，无文本层），需要 OCR | 真实样本：third-party upload (URL withheld)；仓库 §2.5.2 记录 `source level: ocr` |
| Internet Banking | 文本/PDF 片段；`ID transação:` 标签 | 仓库 §2.5.3 引用 third-party upload (URL withheld)（扫描件，`pdftotext` 为空，片段来自搜索引擎抽取） |

**Share formats：** `pdf_text`（Gerenciador）+ `image`（App 的图片型 PDF）。没有找到“纯文本分享”或“单独图片文件”的官方说明；如果 App 只导出 PDF，`image` 表示“PDF 内是图片、需 OCR”，不是“导出 .png”。

### 5.2 E2E 标签

| 渠道 | 标签 | 例子 |
|---|---|---|
| Gerenciador | `ID da transação:` | `E00360305202609291330xxxxxxxxxxx` |
| Internet Banking | `ID transação:`（无 “da”） | 仓库 §2.5.3 |
| App | `ID transação`（无冒号、无 “da”） | `E00360305202612051541xxxxxxxxxxx` |

**陷阱：** 同一屏还有 `Código da operação`（11 位，如 `00000000000`）、`Chave de segurança`（16 位，如 `LE0AQ0QWR00APREM`）、`Identificador`（TxId）。解析器必须按 E2E 形状（`^[ED][0-9A-Z]{8}[0-9]{12}[A-Za-z0-9]{11}$`）兜底，不能把 `Identificador` 当 E2E。App 的 OCR 可能把 `ID transação` 标签整个丢掉，只剩一行 32 字符的 `E…`；仓库已要求“孤立 E 串”兜底。(Gerenciador 样本: third-party upload (URL withheld), App 样本: third-party upload (URL withheld), 仓库 `docs/research/receipt-layouts.md` §2.5)

### 5.3 是否通过 e-mail 发收据

**unknown。** 没有找到 Caixa 官方页面说“Pix 收据自动发到邮箱”。App/Gerenciador 的样本只写“Compartilhar comprovante”“Alô CAIXA”，没有 email 页脚；第三方文章也没有说 Caixa 自动邮件发收据。不要把它当默认能力。(Gerenciador 样本: third-party upload (URL withheld))

### 5.4 是否有公开的真实样本

**有，但都是第三方公开的，不是 Caixa 官方帮助中心/新闻材料：**

- Gerenciador 文本层 PDF：third-party upload (URL withheld)
- App 图片型 PDF：third-party upload (URL withheld)
- Internet Banking 扫描片段：third-party upload (URL withheld)

没有找到 Caixa 官方 `.gov.br` 帮助页直接挂出的 Pix 收据样本。`sample_published = yes` 指的是“公开网络上存在真实样本”，不是“Caixa 官方发布”。

## 6. Open Finance

**Caixa 是数据转出方（transmitter），也是账户持有人/支付发起方。** Open Finance Brasil 官方目录 `data.directory.openbankingbrasil.org.br/participants` 里，`CAIXA ECONOMICA FEDERAL` 的记录：

- `RegistrationId: "00360305"`，`RegistrationNumber: "00360305000104"`；
- `OrgDomainRoleClaims`：`DADOS`、`CONTA`、`CCORR`、`PAGTO`，状态均为 `Active`；
- `AuthorisationServers[].ApiResources[].ApiFamilyType` 包含 `accounts`、`consents`、`credit-cards-accounts`、`payments-pix`、`payments-pix-recurring-payments`、`payments-pix-recurring-payments-automatic` 等。

来源：`https://data.directory.openbankingbrasil.org.br/participants`（官方目录 JSON）。

**Payments API 的具体端点（目录中的 `ApiDiscoveryEndpoints`）：**

- `payments-consents` v5.0.0：`https://api.openbanking.caixa.gov.br/open-banking/payments/v5/consents`
- `payments-pix` v5.0.0：`https://api.openbanking.caixa.gov.br/open-banking/payments/v5/pix/payments`
- `payments-pix-recurring-payments` v2.2.1：`https://api.openbanking.caixa.gov.br/open-banking/automatic-payments/v2/pix/recurring-payments/{recurringPaymentId}`
- `payments-recurring-consents` v2.2.1：`https://api.openbanking.caixa.gov.br/open-banking/automatic-payments/v2/recurring-consents/{recurringConsentId}`

`payments-pix` 的 `POST /pix/payments` 创建支付发起，`GET /pix/payments/{paymentId}` 查状态；响应 required 包含 `endToEndId`。这只对持牌 ITP 开放，不对普通账户持有人或 DREX 开放。([OF Payments 4.0.0 OAS](https://raw.githubusercontent.com/OpenBanking-Brasil/openapi/main/swagger-apis/payments/4.0.0.yml))

Caixa 自己的 OF FAQ 也写“A CAIXA é participante do Open Finance”，并同时描述 PF 与 PJ 的 `Trazer Dinheiro` 流程。([Caixa OF FAQ](https://www.caixa.gov.br/open-finance/perguntas-frequentes/Paginas/default.aspx))

**有开发者 API 的聚合器（已确认列出 Caixa）：**

| 聚合器 | Caixa 覆盖 | 关键字段/限制 | 来源 |
|---|---|---|---|
| **Pluggy** | `Caixa Econômica Federal`（Pessoal, Empresarial）Accounts/Transactions 均绿；`Caixa Tem`（Pessoal）；`CAIXA - clientes sem conta`（Pessoal, Empresarial，仅 Transactions/Credit Cards） | `GET /v2/transactions`；`paymentData.payer/receiver` 有 `name`、`documentNumber`、`routingNumberISPB`；`referenceNumber` 不是文档化的 E2E | `https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage`，`https://docs.pluggy.ai/en/docs/products/transactions` |
| **Belvo** | `Caixa` `ofcaixa_br_retail`（Varejo）与 `ofcaixa_br_business`（Negócios），Accounts/Transactions 均绿，12 个月历史 | `counterparty.document_number`；`transactionId` 不保证 E2E | `https://developers.belvo.com/pt-br/developer_resources/resources-available-institutions` |
| **Klavi** | `104 CAIXA`（BOTH）；`1104 CAIXA Tem`（NATURAL）；`3104 CAIXA - clientes sem conta`（BOTH） | `GET` transactions；`partieCnpjCpf`；`partieCompeCode`（COMPE，不是 ISPB） | `https://docs.klavi.ai/connect/participant-institutions`，`https://docs.klavi.ai/connect/Pe09-v1` |
| **Openi (Openi4Devs)** | Caixa PJ/PF；页面明确“Caixa tem contas PJ e PF entre as instituições disponíveis para conexão” | `payer`/`receiver` 含姓名、文档、`routingNumberIspb`；自有 schema | `https://openi.com.br/integracoes/caixa`，`https://developer.openi.com.br/docs/openfinance/bank-account/list-transactions` |

**Celcoin：未确认。** Celcoin 的支持文章只把用户指向 Open Finance 官方“Quem Participa”，没有给出自己的 Caixa 覆盖表；它的公开 API 文档也没有一页明确写“Caixa supported”。因此不把 Celcoin 放进 `aggregators`，列在 Unverified。([Celcoin 支持文章](https://suporte.celcoin.com.br/hc/pt-br/articles/8014476762651-Quais-institui%C3%A7%C3%B5es-participam-do-Open-Finance))

**关键限制：** Open Finance Brasil 的 Accounts API 交易资源**没有 `endToEndId`**。官方字典字段是 `transactionId`、`completedAuthorisedPaymentType`、`creditDebitType`、`transactionName`、`type`、`typeAdditionalInfo`、`transactionAmount.amount`、`transactionAmount.currency`、`transactionDateTime`、`partieCnpjCpf`、`partiePersonType`、`partieCompeCode`、`partieBranchCode`、`partieNumber`、`partieCheckDigit`、`codeISPB`；没有 `endToEndId`、`partieName`、`txid`、`rtrId`。`transactionId` 是“Código ou identificador único prestado pela instituição”，不保证是 E2E。([官方字典 CSV](https://raw.githubusercontent.com/OpenBanking-Brasil/openapi/main/dictionary/accountsGetAccountsAccountIdTransactions_v2.5.0.csv), [OF 指引](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096252/Orienta+es+-+DC+Contas))

**对 DREX：** Caixa 的 OF 连接只能作为“发现/补全”通道；它能把 `direction`、`amount_cents`、`occurred_at`、`partieCnpjCpf`、`codeISPB`、`transactionName` 带回来，但不能当 E2E 主键。若 `transactionId` 恰好符合 E2E 形状，才可以升级为 history entry；否则只能进 `unconfirmed`。([DREX 合同](https://github.com/VeigaPunk/drex/blob/main/docs/CONTRACT.md))

## 7. Cost and friction

### 7.1 官方费率（PJ，2026-12-02 公布）

来自 `https://www.caixa.gov.br/Downloads/tabelas-tarifas-pessoa-fisica-pessoa-juridica/tabela-de-tarifas-pj.pdf`：

| 项目 | 费率 | 备注 |
|---|---|---|
| `PIX Transferência`（PJ→PF 手工/Chave/Iniciador；PJ→PJ 手工/Chave） | **0,89%**，min **R$ 1,00**，max **R$ 8,50** | 发送侧 |
| `PIX Compra`（PF→PJ 或 PJ→PJ，静态 QR/Chave/Iniciador/手工） | **0,89%**，min **R$ 1,00**，max **R$ 130,00** | 接收侧 |
| `PIX Checkout`（PF→PJ 或 PJ→PJ，动态 QR） | **1,20%**，min **R$ 1,00**，max **R$ 130,00** | 接收侧 |
| `CONVÊNIO PIX AUTOMÁTICO CAIXA — Tarifa por transação do convênio` | **R$ 5,00 / transação** | Pix Automático |

脚注：`Para envio e recebimento de Pix de qualquer modalidade, não será cobrada Tarifa Pix de clientes Pessoa Jurídica MEI - Microempreendedor Individual, clientes PJ EI - Empresário Individual e de clientes Pessoa Jurídica Pública.` 也就是说 MEI/EI/公共 PJ 免 Pix 费率；但 API 接入仍要合同，不等于 API 免费或自助。([PJ 费率表](https://www.caixa.gov.br/Downloads/tabelas-tarifas-pessoa-fisica-pessoa-juridica/tabela-de-tarifas-pj.pdf))

**没有公开的 API setup/月费。** 官方文档只说“A CAIXA recebe a tarifa pela prestação do serviço, conforme tarifa do Convênio publicada na Tabela da CAIXA ou a negociada no momento da contratação”；没有单列“API 接入费”。([documento técnico v1.0.3](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/documento-tecnico-convenio-pix-automatico.pdf))

### 7.2 摩擦

- **必须走经理/agency**：没有 portal 自助注册；合同可在 Gerenciador 或 agency 签，但 ClientID 要 agency 走 GESAT/CO512，GESAT 每周汇总一次，ClientID 邮件发给签约人。([manual §2.3.1.1](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf))
- **门户不可用**：`desenvolvedores.caixa.gov.br` 504；`developers.caixa.gov.br` NXDOMAIN；ACBr 2024 记录登录后空白、后来链接消失。([OF 目录](https://data.directory.openbankingbrasil.org.br/participants)；[ACBr](https://www.projetoacbr.com.br/forum/topic/80862-api-cef/))
- **文档只给合同客户**：BCB issue #551 的 2026-06 评论说“só consegui documentação através do beneficiário da conta que solicitou diretamente ao gerente. Por um caminho público esta documentação não está disponível.”([BCB issue #551](https://github.com/bacen/pix-api/issues/551))
- **生产时间未知**：没有公开 SLA；手册只说 GESAT 每周汇总、ClientID 邮件，实际从签约到生产可能以周计。([manual](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf))
- **最低合同/最低量未知**：没有公开最低交易量或最低月费；只有 Tarifa do Convênio 按表/谈判。([documento técnico v1.0.3](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/documento-tecnico-convenio-pix-automatico.pdf))

### 7.3 第三方集成商的说法（旁证，非一手）

- **Kobana** 把 Caixa 列为“API Disponível / EDI-CNAB / Boletos / PIX / FGTS”，并写 API 开通 `Setup: 3-7 dias úteis`；PIX 功能写“QR Code dinâmico e estático, cobrança imediata, webhooks e devoluções”，Extratos 写“Importação automática, histórico completo”。这是集成商的产品页，不代表 Caixa 官方 SLA，但可作为“确实存在合同后 API + webhook”的旁证。([Kobana](https://www.kobana.com.br/integracoes/bancos/caixa/))
- **Datanomik** 则写“A Caixa não tem hoje uma API direta disponível por parceria, então essa opção não aparece aqui”，只提供 proprietary connection 和 Open Finance；它还确认 Caixa 的 `Código COMPE 104`、`ISPB 00360305`。这与 Kobana/Integre 的“有 Pix API”不矛盾：Datanomik 说的是**账户/流水**的 direct partner API，而 Pix 收款 API 是另一个合同产品。([Datanomik](https://datanomik.com/integracoes/caixa))
- **KMEE** 把 Caixa 描述为“最官僚”的一家：`Gerente+SOAP`、`Sandbox limitado`、`Custo de integração alto`，并说 Cobrança 仍以 WebService XML/SOAP 为主（`barramento.caixa.gov.br/sibar/...`、`SGCBS02P`）。这是 2026-05 的二手对比，用于校准“摩擦高”的判断。([KMEE](https://kmee.com.br/blog/comparativo-apis-bancarias-erp-brasil-2026/))

**综合判断：** Caixa 的 Pix 收款 API 是可用的，但接入不是自助；账户/流水没有公开 direct API，只有 CNAB/OF。第三方在“是否有 API”上说法不一，是因为他们把“Pix 收款 API”“Cobrança/SICOB API”“账户流水 API”混在一起。DREX 应把三者分开建模。

## 8. What DREX would need for this institution

### 8.1 个人账户（PF）

**今天最好的路径：收据 + Open Finance，不用等 Caixa 的 API。**

1. **收据主路径**：用户在 App/Internet Banking 里导出 `Comprovante de Pix`（PDF 文本层或图片型 PDF），DREX Android 端把文本层或 OCR 文本发到 `POST /v1/ingest/receipt`。Caixa 的三种标签（`ID da transação:`、`ID transação:`、`ID transação`）和孤立 `E…` 兜底都要覆盖；`Código da operação`/`Chave de segurança`/`Identificador` 不能当 E2E。(Gerenciador 样本: third-party upload (URL withheld), App 样本: third-party upload (URL withheld), 仓库 `server/src/receipt.ts` 已有 `id da transacao`/`id transacao` 标签和 `LOOSE_E2E` 形状匹配)
2. **Open Finance 补全**：用 Pluggy `Meu Pluggy`（个人免费、5 个连接、同一 titular、24h 更新）或 Belvo/Openi 的 PF 连接，拉 Accounts API 交易，映射 `creditDebitType`、`transactionAmount.amount`、`transactionDateTime`、`partieCnpjCpf`、`codeISPB`、`transactionName`；没有 E2E 时进 `unconfirmed`，等收据/其他来源确认。([Pluggy coverage](https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage), [Meu Pluggy](https://www.pluggy.ai/meu-pluggy), [Belvo](https://developers.belvo.com/pt-br/developer_resources/resources-available-institutions), [Openi](https://openi.com.br/integracoes/caixa))
3. **不要指望**：PF 没有公开的直连 API Pix、没有银行直连发送 API、没有公开的直连 REST 流水 API。Open Finance 的 `payments-pix` 只对持牌 ITP 开放，DREX 不能直接调；PF 的 outgoing 仍靠收据/OF Accounts。([Pix Automático 产品页](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Paginas/default.aspx), [Extrato Eletrônico](https://www.caixa.gov.br/empresa/extrato-eletronico/Paginas/default.aspx), [OF Payments 4.0.0 OAS](https://raw.githubusercontent.com/OpenBanking-Brasil/openapi/main/swagger-apis/payments/4.0.0.yml))

### 8.2 企业账户（PJ/Governo）

**今天最好的路径：签 Convênio Pix com API，收 side 用 `GET /pix` + webhook；发 side 仍靠收据/OF；流水用 CNAB 240/OF。**

1. **合同**：通过 Gerente/Agência 申请 `Convênio Pix`（Pix Automático 或经理口中的“Pix com API”）；agency 走 GESAT/CO512，等 ClientID 邮件；拿 `client_id`、`client_secret`、`apikey`，确认是否需要 A1/银行证书。([manual §2.3.1.1](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf), [Integre](https://integreerp.com/ajuda/pix-pela-caixa-no-caixa))
2. **收 side**：用 `GET /pix?inicio=&fim=` 轮询（24h 切片、1000/页），把 `pix[]` 映射到 canonical；同时注册 `PUT /webhook/{chave}` 收实时通知。注意 webhook 只覆盖带 `txid` 的收款，没有 `txid` 的只能靠 `GET /pix`。([BCB openapi](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml), [documento técnico v1.0.3](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/documento-tecnico-convenio-pix-automatico.pdf))
3. **发 side**：银行直连没有发送 API；用收据（企业付款的 comprovante）或 OF Accounts 的 `DEBITO` 行进 `unconfirmed`。Pagamento a Fornecedor 是 CNAB 240 文件，不是 API。若企业要做“由 DREX 发起的新 Pix”，唯一能拿 E2E 的 API 是 OF `payments-pix`，但必须由持牌 ITP 调用；DREX 不是 ITP，只能找 ITP 合作。([Pagamento a Fornecedor](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/pagamentos/fornecedor/Paginas/default.aspx), [OF Payments 4.0.0 OAS](https://raw.githubusercontent.com/OpenBanking-Brasil/openapi/main/swagger-apis/payments/4.0.0.yml))
4. **流水**：Extrato Eletrônico CNAB 240（日/周/双周/月）或 OF；两者都没有 E2E，OF 也没有对手方姓名。([Extrato Eletrônico](https://www.caixa.gov.br/empresa/extrato-eletronico/Paginas/default.aspx), [CNAB 240 PDF](https://www.caixa.gov.br/Downloads/extrato-eletronico-conciliacao-bancaria/Manual_de_Leiaute_CNAB_240_Extrato_Eletronico_Para_Conciliacao_Bancaria.pdf))

### 8.3 Concrete DREX work items

1. **新增 Caixa 出站连接器配置**：`client_id`、`client_secret`、`apikey`、可选 `cert`/`key`（PEM 或 A1 PFX）、`base_url`（sandbox/prod）、`token_url`；token 缓存 15 min，提前刷新；每个请求带 `Authorization: Bearer …`、`apikey`、稳定的 `User-Agent`。([manual §1.2.8/§2.3](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf))
2. **实现 `GET /pix` 拉取器**：解析 `{parametros, pix:[...]}`；映射 `pix[].endToEndId → e2e_id`、`pix[].valor → amount_cents`、`pix[].horario → occurred_at`、`pix[].txid`、`pix[].chave`、`pix[].infoPagador → description`；`pix[].devolucoes[]` 中 `status=DEVOLVIDO` 的生成 `kind=refund`，`e2e_id = rtrId`、`refund_of = 父 endToEndId`。([BCB openapi](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml))
3. **分页与水位**：`paginacao.itensPorPagina` 最大 1000，默认 100；`inicio`/`fim` 必填；BCB 没有最大窗口，Caixa 没有补写，默认按 24h 切片并持久化 `last_seen`，避免一次大窗口被 PSP 拒绝或超时。([BCB openapi](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml))
4. **注册/续期 webhook**：`PUT /webhook/{chave}` body `{"webhookUrl":"https://…/v1/hooks/<ingest_token>"}`（**不要把 `/pix` 写进 webhookUrl**；BCB 会追加 `/pix`，正好落到 DREX 的 `POST /v1/hooks/<ingest_token>/pix`）；`GET` 校验、`DELETE` 换 URL；如果合同含 Pix Automático，再处理 `webhookrec`/`webhookcobr`。([documento técnico v1.0.3 §17.3](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/documento-tecnico-convenio-pix-automatico.pdf), [BCB openapi 2.10.0](https://raw.githubusercontent.com/bacen/pix-api/2.10.0/openapi.yaml))
5. **回调安全**：Caixa 没有文档化签名/HMAC/header token；保留 DREX 的 path secret（`/v1/hooks/<ingest_token>/pix`）作为第二因子，并在反向代理上支持可选 mTLS 客户端证书校验。不要假设 Caixa 会带 `apikey` 或 HMAC；上线前向经理/合同确认 CA、证书和 IP allowlist。([DREX 合同](https://github.com/VeigaPunk/drex/blob/main/docs/CONTRACT.md))
6. **对手方补全**：BCB `Pix` 对象没有付款人姓名/CPF/CNPJ；只有 `infoPagador` 自由文本（≤140 字符）。如果 `txid` 存在且 scope 允许，额外 `GET /cob/{txid}` 或 `GET /cobv/{txid}` 读 `devedor.nome`/`devedor.cpf`/`devedor.cnpj`；否则 `counterparty` 留 null。([BCB openapi](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml))
7. **收据 fixture/回归**：加入 Caixa 三套 fixture（Gerenciador 文本 PDF、IB 文本、App 图片 PDF），断言 `ID da transação`/`ID transação`/孤立 `E…` 都能提取；断言 `Código da operação`（11 位）、`Chave de segurança`（16 位）、`Identificador` 不会被误判；OCR 路径标 `source=receipt_ocr`。(Gerenciador 样本: third-party upload (URL withheld), App 样本: third-party upload (URL withheld))
8. **CNAB 240 Extrato Eletrônico 适配器（可选）**：解析 Segment E 的金额/日期/历史，Pix 行按分类码 `120`/`209`/`223` 识别；没有 E2E → 进 `unconfirmed`，`external_id` 用银行给的文档号/流水号；不要 mint E2E。([CNAB 240 PDF](https://www.caixa.gov.br/Downloads/extrato-eletronico-conciliacao-bancaria/Manual_de_Leiaute_CNAB_240_Extrato_Eletronico_Para_Conciliacao_Bancaria.pdf))
9. **Open Finance 连接器**：配置 Caixa 的 Pluggy/Belvo/Klavi/Openi connector；`transactionId` 只有匹配 E2E regex 时才当 history，否则 `unconfirmed`；`partieCnpjCpf`、`codeISPB`、`transactionName` 映射到 canonical；不要假设 `partieName` 存在。([OF 字典](https://raw.githubusercontent.com/OpenBanking-Brasil/openapi/main/dictionary/accountsGetAccountsAccountIdTransactions_v2.5.0.csv), [Pluggy coverage](https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage))
10. **发送 side 分层**：不要写 Caixa 银行直连 sender（没有公开 outgoing API）。历史 outgoing 走收据/OF Accounts `unconfirmed`。若要新增“由 DREX 发起”的 Pix，只能通过持牌 ITP 的 OF `payments-pix`：`POST /pix/payments` → 响应 `endToEndId`；DREX 需要 ITP 合作方，不能自己调用。([manual v3.0](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf), [OF Payments 4.0.0 OAS](https://raw.githubusercontent.com/OpenBanking-Brasil/openapi/main/swagger-apis/payments/4.0.0.yml))
11. **运维/合同文档**：在 connector 说明里写清“没有 portal 自助、必须经理/agency、GESAT CO512、ClientID 邮件、可能以周计”；凭据只进 secret store；记录 `apikey` 轮换和 token 15 min 的运维要求。([manual §2.3.1.1](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf))
12. **Sandbox 配置**：默认 `logindes.caixa.gov.br` + `api.caixa.gov.br:8443/sandbox/servicos-bancarios/requisicoes/pix-automatico`；把 base URL 做成可配置，因为手册另一处示例 `sandbox.caixa.gov.br/pix-automatico/v1/` 在 2026-12-07 无 DNS，且真实 sandbox 可能按合同下发。([manual §2.1/§4](https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf))

## Unverified

1. **Caixa 是否在 Pix Automático 之外单独卖“API Pix”**（例如只做一次性 `cob`/`cobv` 收款，不签 Pix Automático）。公开手册只有 Pix Automático；第三方 Integre 说经理可开“convênio de Pix com API”，但没有官方文档。
2. **OAuth scope 的准确名称和集合**。手册让你看 Swagger，但 Swagger 不在公开网络；不能假设 BCB 的 `cob.read`/`pix.read`/`webhook.write` 就是 Caixa 的 scope。
3. **Webhook 回调认证**：Caixa 是否用 mTLS、哪家 CA、是否校验客户端证书、是否有 IP allowlist/header token/HMAC。官方文档全部未写。
4. **Webhook 重试策略**：次数、退避、超时、顺序、去重键、失败是否死信。BCB 把 SLA 留给 PSP，Caixa 未补写。
5. **生产 webhook 的真实 payload**：是否严格等于 `{"pix":[...]}`，是否有额外字段、字段大小写/类型差异，`chave`/`txid` 是否总带。
6. **`GET /pix` 的 Caixa 侧最大窗口和保留期**：BCB 没有上限，Caixa 没有另写；能回溯多久、是否只返回 convênio 相关收款，均未确认。
7. **`GET /pix` 在当前 v3.0 产品里是否仍然暴露**：v1.0.3 技术文档 §17.2/§17.3 确认 `Pix`，v3.0 手册正文删掉了；可能是文档精简，也可能是产品范围变化。
8. **是否存在合同后的 REST 流水 API**：开发者门户 `desenvolvedores.caixa.gov.br` 当前 504，无法确认其内容；公开材料只有 CNAB 240/OF。
9. **Caixa 是否自动 e-mail 发 Pix 收据**：没有官方页面确认；样本只显示 App/Gerenciador 内分享。
10. **证书要求**：手册没有 mTLS 章节；第三方说可能 A1 或银行 `.crt/.key`；CodeSpar 声称强制 mTLS 但路径是猜的。需要合同/Swagger 确认。
11. **MEI/EI 是否能开 API Pix**：费率表给 MEI/EI 免 Pix 费，但 API 接入仍要合同；官方没有说 MEI/EI 可自助或必可开。
12. **Celcoin 是否支持 Caixa**：Celcoin 支持文章只指向官方 Open Finance 目录，没有自己的 Caixa 覆盖表；未确认。
13. **最低合同/最低交易量/生产 credential 时间**：没有公开数字；GESAT 每周汇总只是内部流转，不等于总时长。
14. **`apikey` 是否也用于 `PUT /webhook/{chave}` 和 `GET /pix`**：手册说“每个请求”都要带，但错误目录/标准端点没有逐条列 header；按“每个请求”实现，待实测。
15. **Caixa 的 `GET /pix` 是否返回 `devolucoes` 的 `rtrId`**：BCB schema 有；Caixa 没有给响应样例。

## 参考源（按重要性）

**Caixa 官方**
- Pix Automático 产品页：`https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Paginas/default.aspx`
- API Pix Automático 手册 v3.0：`https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/api-pix-automatico-manual-tecnico.pdf`
- Documento Técnico Convênio Pix Automático v1.0.3（2025-12-15）：`https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/documento-tecnico-convenio-pix-automatico.pdf`
- FAQ Convênio Pix Automático：`https://www.caixa.gov.br/empresa/pagamentos-recebimentos/recebimentos/pix-automatico/Documents/FAQ_Convenio_Pix_Automatico.pdf`
- PJ 费率表（2026-12-02）：`https://www.caixa.gov.br/Downloads/tabelas-tarifas-pessoa-fisica-pessoa-juridica/tabela-de-tarifas-pj.pdf`
- Extrato Eletrônico：`https://www.caixa.gov.br/empresa/extrato-eletronico/Paginas/default.aspx`
- CNAB 240 Extrato Eletrônico v005（2022-05）：`https://www.caixa.gov.br/Downloads/extrato-eletronico-conciliacao-bancaria/Manual_de_Leiaute_CNAB_240_Extrato_Eletronico_Para_Conciliacao_Bancaria.pdf`
- Pagamento a Fornecedor：`https://www.caixa.gov.br/empresa/pagamentos-recebimentos/pagamentos/fornecedor/Paginas/default.aspx`
- Open Finance FAQ：`https://www.caixa.gov.br/open-finance/perguntas-frequentes/Paginas/default.aspx`
- Gerenciador Governo：`https://gerenciador.caixa.gov.br/governo/`
- 开发者门户（2026-12-07 504）：`https://desenvolvedores.caixa.gov.br/`

**BCB / Open Finance Brasil**
- `bacen/pix-api`：`https://github.com/bacen/pix-api`；OAS：`https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml`
- Open Finance 参与者目录：`https://data.directory.openbankingbrasil.org.br/participants`
- Accounts 交易字典 v2.5.0：`https://raw.githubusercontent.com/OpenBanking-Brasil/openapi/main/dictionary/accountsGetAccountsAccountIdTransactions_v2.5.0.csv`
- OF 指引 [DC] Contas：`https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/1739096252/Orienta+es+-+DC+Contas`

**聚合器**
- Pluggy coverage：`https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage`
- Belvo institutions：`https://developers.belvo.com/pt-br/developer_resources/resources-available-institutions`
- Klavi participants：`https://docs.klavi.ai/connect/participant-institutions`
- Openi Caixa：`https://openi.com.br/integracoes/caixa`

**第三方/旁证（不是一手来源）**
- Integre ERP 接入指南：`https://integreerp.com/ajuda/pix-pela-caixa-no-caixa`
- BCB issue #551：`https://github.com/bacen/pix-api/issues/551`
- ACBr 论坛 API CEF：`https://www.projetoacbr.com.br/forum/topic/80862-api-cef/`
- KMEE 12 家银行 API 对比：`https://kmee.com.br/blog/comparativo-apis-bancarias-erp-brasil-2026/`
- CodeSpar `@codespar/mcp-caixa`（alpha，路径未验证）：`https://www.npmjs.com/package/@codespar/mcp-caixa`
