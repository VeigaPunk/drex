# BCB API Pix 规范调研

**调研日期**: 2026-12-07  
**对象**: Banco Central do Brasil（BCB）"API Pix" 的 OpenAPI 规范、配套《Manual de Padrões para Iniciação do Pix》与 Pix 法规  
**稳定版**: tag `2.10.0`，commit `3d1b6997a397c745a5bc4c0e53c6abc835fe89db`  
**规范文件**: <https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml>  
**手册**: <https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf>  
**方法**: 从 GitHub tag 直接下载 `openapi.yaml`，从 BCB 下载 v2.10.0 手册 PDF，从 BCB 规范 API 读取 Resolução BCB nº 1/2020 的全文；所有行号均指 tag `2.10.0` 的 `openapi.yaml`。

## 0. 结论摘要

> 摘要中的每条结论在正文对应小节都有逐条 URL/行号来源；本报告的行号均指 tag `2.10.0` 的 `openapi.yaml`。

- **稳定版是 2.10.0**，GitHub Release 发布于 **2026-08-19T15:16:46Z**；配套手册 v2.10.0 由 **Instrução Normativa BCB nº 769, de 19/8/2026** 公布（DOU 20/8/2026）。**2.11.0-rc1** 于 **2026-10-29T19:28:54Z** 发布，但截至 2026-12-07 仍是 release candidate，`master` 也指向 rc1。
- Webhook 按 **Pix 密钥（chave）** 注册：`PUT /webhook/{chave}`，请求体只有 `{"webhookUrl": "https://..."}`；PSP 随后向 **`{webhookUrl}/pix`** 发 **`POST`**，请求体为 `{"pix": [Pix, ...]}`。
- Callback 的 `Pix` 对象**没有 `pagador` 字段**；字段只有 `endToEndId`、`txid`（schema 可选）、`valor`、`horario`、`componentesValor`、`chave`、`infoPagador`、`devolucoes`。`pagador` 只出现在 Pix Automático 的 recorrência 数据结构里，不在 Pix callback 里。
- **只通知与 `txid` 关联的已收 Pix**；普通无 `txid` 的收款不会触发 webhook。API 也只覆盖**收款**（received Pix），不提供发送 Pix 或查询已发送 Pix 的端点；唯一的资金流出操作是对已收 Pix 发起 devolução（退款）。
- Webhook **没有任何规范化的重试/投递保证**：OAS 明确把 SLA 交给每个 PSP 自定；只定义了接收方返回 `200`，没有重试次数、退避、顺序、去重键或签名。
- Callback 走 **mTLS**，`security: []`（无 OAuth）；规范没有定义 HMAC/签名头。`webhookUrl` 的 schema 只要求 `format: uri`，没有强制 `https`，但 mTLS 实际上要求 TLS。
- `GET /pix` 的 `inicio`/`fim` **必填**；规范**没有规定最大查询窗口**，只规定 `fim < inicio` 非法、`cpf` 与 `cnpj` 不能同时给、分页不能为负；分页 `itensPorPagina` 最大 **1000**，默认 **100**。
- OAuth2 是 **client credentials** + mTLS（RFC 8705，证书绑定 token）；scope 共 24 个，pixhist 相关的是 `pix.read`、`webhook.read`、`webhook.write`（如需退款才要 `pix.write`）。
- 规范里有多处 OAS 文本/示例缺陷（详见第 8 节），包括 `PixConsultados.required` 写成 `cobs`、`WebhookPixBody` 没声明 `pix` 必填、webhook 示例把 `devolucoes` 写成对象而 schema 是数组、`WebhookCompleto` 要求 `cnpj` 但官方示例返回 `chave` 等。

## 1. 当前版本与发布日期

### 1.1 稳定版

- GitHub 仓库 README 明确写："**Release atual: 2.10.0**"（<https://github.com/bacen/pix-api/blob/2.10.0/readme.md>）。
- GitHub Release `2.10.0` 的发布时间是 **2026-08-19T15:16:46Z**，tag 指向 commit **`3d1b6997a397c745a5bc4c0e53c6abc835fe89db`**（<https://github.com/bacen/pix-api/releases/tag/2.10.0>；GitHub tags API 同样返回该 sha：<https://api.github.com/repos/bacen/pix-api/tags>）。
- 与之配套的手册是 **《Manual de Padrões para Iniciação do Pix》Versão 2.10.0**。BCB 的 **Instrução Normativa BCB nº 769, de 19 de agosto de 2026** 第 1 条写明："Esta Instrução Normativa divulga a versão 2.10.0 do Manual de Padrões para Iniciação do Pix, que compõe o Regulamento do Pix, conforme art. 2º do Regulamento anexo à Resolução BCB nº 1, de 12 de agosto de 2020."；DOU 为 **20/8/2026, Seção 1, p. 78/79**；该 IN 同时 revoga a IN BCB nº 658/2025（<https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?numero=769&tipo=Instru%C3%A7%C3%A3o%20Normativa%20BCB>）。
- 手册自身第 2 节要求：技术文档必须使用与手册**相同版本号**的 OpenAPI tag，例如 `2.1.0`；因此 `2.10.0` 手册对应 `2.10.0` 规范（<https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf>，Anexo II §2）。

### 1.2 下一版（release candidate）

- `2.11.0-rc1` 的 GitHub Release 发布时间是 **2026-10-29T19:28:54Z**，tag commit **`f34b6ff4f8ff861c91c6c89a03db49838e230bc5`**（<https://github.com/bacen/pix-api/releases/tag/2.11.0-rc1>）。
- 截至 2026-12-07，`master` 的 `info.version` 仍是 **`2.11.0-rc1`**，没有 `2.11.0` 正式 tag（<https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml>；GitHub tags/releases API 的最新项均为 rc1）。
- 2.11.0-rc1 对本文主题的增量包括：`Pix` 增加可选的 `tributo`（Split Tributário）和 `valorLiquido`；新增 `WebhookCob`/`WebhookCobV` 标签和 `/webhookcob`、`/webhookcobv` 端点；新增 `CONCLUIDA_POR_OUTRO_ARRANJO`、`REMOVIDA_PELO_PSP_BOLETO` 等 cobv 状态；`MED_PIX_AUTOMATICO` natureza 被标记为 deprecated、将在下一 major 移除（<https://github.com/bacen/pix-api/blob/2.11.0-rc1/changelog.md>）。
- 因此：**生产集成应以 2.10.0 为基线**，但接收方必须能容忍 2.11 新增字段；OAS 明确把"新增响应字段、可选参数、枚举值"列为向后兼容变更，客户端必须不破（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L20-L40>）。

## 2. 谁可以使用；覆盖收款还是付款

### 2.1 法规上的主体

- **usuário final**（最终用户）被定义为"pessoa natural ou pessoa jurídica (de natureza privada ou pública) que utiliza o Pix como pagadora ou como recebedora"——即自然人（PF）或法人（PJ，含公私性质），既可以是付款方也可以是收款方（Regulamento do Pix, art. 3º, XX；<https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?numero=1&tipo=Resolu%C3%A7%C3%A3o%20BCB>）。
- **usuário recebedor** 是"usuário final que, no processamento do Pix, tem a sua conta transacional creditada"（同条 XXII）；**usuário pagador** 是账户被扣款的一方（XXI）。
- **API Pix** 被定义为"interface de programação de aplicações padronizada pelo Banco Central do Brasil para possibilitar que o usuário final possa automatizar a interação com o participante do Pix que lhe presta serviço de pagamento"（同条 XXIII；Art. 15-A 同旨）。

### 2.2 当前规范实际服务的是收款方

- OAS 开头写："A API Pix padroniza serviços oferecidos pelo **PSP recebedor** no contexto do arranjo Pix, direcionando: - o gerenciamentos de cobranças, com e sem recorrências, em lotes ou não; - o acompanhamento dos Pix e suas devoluções; - as consultas."（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L8-L13>）。
- 手册明确："Nesse contexto, a presente versão da API Pix busca automatizar a interação do **usuário recebedor** com seu prestador de serviços de pagamento (PSP), a fim de gerar cobranças e confirmar o recebimento do pagamento dessas cobranças por meio do Pix, bem como iniciar um processo de cobranças recorrentes, o Pix Automático."（Manual 2.10.0, Anexo II §3；PDF）。
- 手册列出 recebedor 可通过 API Pix 做的事：I 生成 cobranças；II 修改；III 删除；IV 通过 Pix recebidos 验证收款；V 对账；VI 支持 devolução；VII–IX 管理 recorrências/cobranças recorrentes（Manual 2.10.0, Anexo II §3）。
- 因此，**API Pix 的标准端点覆盖的是"收到的 Pix"（credited to the recebedor's account）**，不是账户持有人发出的 Pix。`GET /pix` 的方法摘要就是 "Consultar Pix recebidos"，描述是 "Endpoint para consultar Pix recebidos"（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L1680-L1710>）。
- 规范没有任何"发送 Pix"或"列出已发送 Pix"的端点；完整 path 列表见 <https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L911-L2830>。唯一的资金流出操作是 `PUT /pix/{e2eid}/devolucao/{id}`（对一笔已收 Pix 发起退款），它仍然依附于收到的 Pix，不是一般意义上的付款（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L1747-L1818>）。

### 2.3 谁有资格、以什么身份接入

- 法规允许任何 **usuário final（PF 或 PJ）** 通过 API Pix 自动化其与 PSP 的交互；但**当前手册和规范实现的是 recebedor 侧**（见 2.2）。付款方没有等价的"列出已发 Pix"端点。
- API 客户端凭据（`client_ID`）必须**绑定到 recebedor 的 CPF 或 CNPJ**，并且"deve permitir acesso a recursos apenas de contas transacionais de titularidade do CNPJ ou CPF associado"（Manual 2.10.0, Anexo II §3.1, item 8）。也就是说，一个凭据只能访问同一 CPF/CNPJ 名下的账户，不能跨持有人。
- **是否真的能用到某个功能，取决于 PSP 合同**：OAS 写明 "Cabe à relação contratual com cada usuário recebedor a concessão da totalidade ou de um subconjunto de acessos relacionados aos produtos ofertados. Por exemplo, o usuário recebedor, ao acessar uma funcionalidade não contemplada no seu escopo contratual, receberá o erro geral `AcessoNegado`"（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L67-L71>）。所以不能假设每个 PSP 都开放全部 tag/scope。
- 如果 PSP 提供 API Pix，法规要求至少覆盖 **Pix Cobrança 的 pagamentos imediatos**（art. 11-A, caput, I），这是 Resolução BCB nº 559, de 23/4/2026 对 art. 15-A §2 的现行写法，自 **1º/7/2026** 生效（<https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?numero=1&tipo=Resolu%C3%A7%C3%A3o%20BCB>）。这**不等于**每个 PSP 都提供全部功能，也不保证对 PF 个人账户开放。
- 个别产品有额外的持有人限制：例如 Pix Automático 的 recebedor 必须是 **pessoa jurídica**（Regulamento art. 11-T §1；<https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?numero=1&tipo=Resolu%C3%A7%C3%A3o%20BCB>），但这不是 API Pix 本身的通用限制。 
- **第三方软件是允许的**：手册脚注 98 把"cliente"定义为 "o hardware e o software utilizado pelo Usuário Recebedor, **ou por terceiro por ele selecionado**, para interagir com a API Pix provida por seu PSP"（Manual 2.10.0, Anexo II §3.2, 脚注 98）。所以 pixhist 可以作为用户选择的第三方客户端，但必须使用**用户自己的** OAuth2 凭据和 mTLS 证书，而不是 pixhist 自己的全国性凭据。

## 3. Webhook 的配置

### 3.1 端点与参数

| 操作 | 端点 | OAuth scope | 关键参数/请求体 | 成功响应 |
|---|---|---|---|---|
| 配置/替换 webhook | `PUT /webhook/{chave}` | `webhook.write` | path `chave`：DICT 密钥，`maxLength: 77`；body `{"webhookUrl": "<uri>"}`，`webhookUrl` 必填 | `200`（无 body） |
| 查询单个 webhook | `GET /webhook/{chave}` | `webhook.read` | path `chave` | `200` `WebhookCompleto`；未建立则 `404` |
| 取消 webhook | `DELETE /webhook/{chave}` | `webhook.write` | path `chave` | `204`；未建立则 `404` |
| 列出 webhooks | `GET /webhook` | `webhook.read` | 可选 `inicio`、`fim`、`paginacao.paginaAtual`、`paginacao.itensPorPagina` | `200` `WebhooksConsultados` |

- `PUT /webhook/{chave}` 的定义见 <https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2017-L2056>；`chave` 的 `maxLength: 77` 在 L2019-L2026；`webhook.write` 在 L2034。
- 请求体 schema `WebhookSolicitado` 只有 `webhookUrl` 一个字段，`required: ["webhookUrl"]`，类型 `string`，`format: uri`（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L5184-L5192>）。原文如下：

```yaml
    WebhookSolicitado:
      type: "object"
      required: ["webhookUrl"]
      title: "Webhook"
      properties:
        webhookUrl:
          type: string
          format: uri
          example: https://pix.example.com/api/webhook/
```

- `GET /webhook/{chave}` 返回 `WebhookCompleto`（`webhookUrl`、`cnpj`、`criacao`）；`DELETE` 返回 `204`（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2084-L2126>）。`GET /webhook` 的查询参数与列表响应见 L2127-L2160。
- `chave` 必须是**有效的 DICT 密钥**且**属于当前 recebedor**；否则 `PUT` 返回 `400 WebhookOperacaoInvalida`，违例包括 "o parâmetro {chave} não corresponde a uma chave DICT válida" 和 "... não corresponde a uma chave DICT pertencente a este usuário recebedor"；`webhookUrl` 不符合 schema 也是 `400`（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L641-L645>）。
- `GET`/`DELETE` 在 webhook 未建立时返回 `404 WebhookNaoEncontrado`（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L647-L652>）。
- 按端点形状，一个 `chave` 对应一个 webhook（OAS 没有明文写"每个 key 最多一个"）：`PUT` 是配置/替换，`GET /webhook/{chave}` 只返回一个对象；`DELETE` 取消。PSP 也保留在密钥不再属于该用户时**单方面移除** webhook 的权利（"O PSP recebedor está livre para remover unilateralmente um webhook que esteja associado a uma chave que não pertence mais a este usuário recebedor."，<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2108-L2117>）。
- 手册把注册过程描述为：用户通过 API Pix 指定接收回调的 **URL base**；每个 webhook 关联一个 Pix 密钥；只有与已注册 webhook 的密钥关联的 Pix 才会被通知（Manual 2.10.0, §6.5.4）。原文："Deve ser atribuída a URL base que receberá os callbacks enviados pelo PSP Recebedor ao usuário recebedor. Cada webhook está associado a uma chave Pix... Se um Pix recebido estiver associado a uma chave que não esteja associado a um webhook, não haverá notificação."（Manual 2.10.0, §6.5.4）。
- **只通知与 `txid` 关联的 Pix**：`PUT /webhook/{chave}` 的描述原文是 "Endpoint para configuração do serviço de notificações acerca de Pix recebidos. Somente Pix associados a um txid serão notificados."（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2028-L2033>）；手册也重申 "Somente Pix associados a um txid serão informados via a funcionalidade webhook."（Manual 2.10.0, §4, IV）。
- `webhookUrl` 的 schema **没有** `https` 强制、没有 host 白名单、没有 path 限制；但 callback 走 mTLS（见第 7 节），实际部署必须是 HTTPS。

### 3.2 回调 URL 的拼接规则

- OAS 的 `callbacks` 键原文是 **`"{$request.body#/webhookUrl}/pix"`**（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2057-L2059>）。也就是说，PSP 把 `PUT` 请求体里的 `webhookUrl` 原样取出，**在后面拼 `/pix`**，然后 `POST` 到该地址。
- 如果注册的 `webhookUrl` 以 `/` 结尾，拼接结果会出现 `//pix`（例如官方示例 `https://pix.example.com/api/webhook/` 加 `/pix`）。规范没有说明 PSP 是否会规范化双斜杠，因此**注册时应去掉尾斜杠**（这是工程推断，不是规范明文；见第 9 节）。
- 回调的路径后缀是固定的 `/pix`，不是 `/webhook`、不是 `/pix/`；handler 必须精确匹配 `POST .../pix`。
- 2.11.0-rc1 新增的 `WebhookCob`/`WebhookCobV` 是**独立**端点 `/webhookcob`、`/webhookcobv`，回调后缀分别是 `/cob`、`/cobv`；它们不改变 Pix 的 `/webhook/{chave}` + `/pix` 机制（<https://github.com/bacen/pix-api/blob/2.11.0-rc1/openapi.yaml#L2402-L2435>、L2478-L2510）。

## 4. PSP 发往接收方的 callback

### 4.1 URL、方法、响应与认证

- **方法**: `POST`（OAS callback 下只定义了 `post`；<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2057-L2083>）。
- **URL**: `{webhookUrl}/pix`（见 3.2）。
- **请求 Content-Type**: `application/json`（`WebhookPixBody` 的 `content` 只有 `"application/json"`；<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L4791-L4806>）。
- **响应**: 只定义了 `200`，描述为 "Notificação recebida com sucesso"（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2081-L2083>）。没有定义 4xx/5xx 的语义，也没有定义重试。
- **认证**: OAS callback 明确写 `security: []`，即**不使用 OAuth2**；callback 描述同时写 "Este serviço está protegido por uma camada de autenticação mTLS."（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2057-L2068>）。因此传输层 mTLS 是唯一被规范点名的认证机制；规范没有定义 HMAC、签名头、共享 secret、nonce 或 timestamp。
- **请求体顶层**: 只有一个字段 `pix`，类型是 `array`，元素是 `#/components/schemas/Pix`（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L4791-L4806>）。`WebhookPixBody` **没有** `type: object`，也**没有** `required: ["pix"]`，所以从纯 OAS 角度看 `pix` 在 schema 上是可选的；但语义上它是通知的唯一载体。

### 4.2 触发条件与批量

- 原文："O callback deve ser acionado sempre que um ou mais Pix associados a um txid forem recebidos pelo usuário recebedor e desde que a chave associada ao Pix em questão esteja associada a um webhook cadastrado."（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2059-L2064>）。
- 也就是说，触发需要同时满足：① Pix 已被 recebedor 收到；② Pix 关联了 `txid`；③ 该 Pix 使用的 chave 注册了 webhook。缺少任一条件就不会有 callback。
- 原文："O callback também deve ser acionado sempre que uma devolução associada a um Pix associado a um txid atinja um status final: `DEVOLVIDO` ou `NAO_REALIZADO`."（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2064-L2066>）。所以同一笔 Pix 可能因为 devolução 的最终状态再次出现在 callback 中。
- **允许批量**："No contexto da estratégia específica de SLA de cada PSP recebedor, é possível agrupar Pix associados a uma mesma chave para economizar acionamentos múltiplos."（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2073-L2076>）。一个 POST 里可以有多个 Pix，不能假设"一 Pix 一请求"。
- **SLA 由每个 PSP 自定**："O SLA específico a ser definido no contexto dos acionamento dos callbacks fica a cargo de cada PSP recebedor. Orienta-se, no entanto, que o SLA seja definido dentro de um limite razoável tendo em vista que a expectativa é que o callback seja um aviso 'on-line' da ocorrência do pagamento."（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2066-L2073>）。
- **不会通知**: 无 `txid` 的 Pix；未注册 webhook 的 chave 上的 Pix；已发送（outgoing）Pix（API 没有这个资源）。手册原文："Pix recebidos que não estejam associados a um txid não gerarão chamadas."（Manual 2.10.0, Anexo I §6.5.4）。

### 4.3 请求体 schema（逐字，来自 OpenAPI 2.10.0）

以下内容直接从 tag `2.10.0` 的 `openapi.yaml` 复制，未改写字段名、type、required 或 pattern。为保持逐字，长 description 也保留；行号是 GitHub blob 的行号。

- `WebhookPixBody`: <https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L4791-L4806>
- `TxId`: <https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L4834-L4855>
- `EndToEndId`: <https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L4856-L4862>
- `DevolucaoId`: <https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L4863-L4867>
- `DevolucaoNatureza`: <https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L4890-L4917>
- `Pix`: <https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L8153-L8359>
- `PixValorOriginal` 到 `PixValorDesconto`: <https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L8555-L8668>
- `Devolucao`: <https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L8669-L8723>

````yaml
    WebhookPixBody:
      description: "Dados para notificação dos Pix."
      required: true
      content:
        "application/json":
          schema:
            properties:
              pix:
                type: "array"
                items:
                  $ref: "#/components/schemas/Pix"
                example:
                  - allOf:
                      - $ref: "#/components/examples/pixWebhook1/value"
                  - allOf:
                      - $ref: "#/components/examples/pixWebhook2/value"
    TxId:
      type: "string"
      title: "Id da Transação"
      description: |
        # Identificador da transação

        O campo `txid` determina o identificador da transação.
        O objetivo desse campo é ser um elemento que possibilite ao PSP do recebedor apresentar ao usuário recebedor a funcionalidade de conciliação de pagamentos.

        Na pacs.008, é referenciado como `TransactionIdentification <txId>` ou `idConciliacaoRecebedor`.

        Em termos de fluxo de funcionamento, o txid é lido pelo aplicativo do PSP do pagador e, 
        depois de confirmado o pagamento, é enviado para o SPI via pacs.008. 
        Uma pacs.008 também é enviada ao PSP do recebedor, contendo, além de todas as informações usuais 
        do pagamento, o txid.
        Ao perceber um recebimento dotado de txid, o PSP do recebedor está apto a se comunicar com o usuário recebedor, 
        informando que um pagamento específico foi liquidado.

        O txid é criado exclusivamente pelo usuário recebedor e está sob sua responsabilidade.
        O txid, no contexto de representação de uma cobrança, é único por CPF/CNPJ do usuário recebedor. Cabe ao 
        PSP recebedor validar essa regra na API Pix.
      pattern: "[a-zA-Z0-9]{26,35}"
    EndToEndId:
      type: "string"
      title: "Id fim a fim da transação"
      description: "EndToEndIdentification que transita na PACS002, PACS004 e PACS008"
      pattern: "[a-zA-Z0-9]{32}"
      minLength: 32
      maxLength: 32
    DevolucaoId:
      type: "string"
      title: "Id da Devolução"
      description: "Id gerado pelo cliente para representar unicamente uma devolução."
      pattern: "[a-zA-Z0-9]{1,35}"
    DevolucaoNatureza:
      type: "string"
      title: "Natureza da Devolução"
      description: |
        Indica qual é a natureza da devolução. Uma devolução pode ser relacionada a um Pix comum (com códigos possíveis: `MD06`, `BE08` e `FR01` da pacs.004 e `REFU` da pacs.008), 
        ou a um Pix de Saque ou Troco (com códigos possíveis:  `MD06` e `SL02` da pacs.004). Na ausência deste campo a natureza deve ser interpretada como 
        sendo de um Pix comum (`ORIGINAL`).

        As naturezas são assim definidas:
          - `ORIGINAL`: quando a devolução é solicitada pelo usuário recebedor e se refere a um Pix comum ou ao valor da compra em um Pix Troco (`MD06`);
          - `RETIRADA`: quando a devolução é solicitada pelo usuário recebedor e se refere a um Pix Saque ou ao valor do troco em um Pix Troco (`SL02`);
          - `MED_OPERACIONAL`: quando a devolução ocorre no âmbito do MED por motivo de falha operacional e se refere a um Pix comum (`BE08`);
          - `MED_FRAUDE`: quando a devolução ocorre no âmbito do MED por fundada suspeita de fraude e se refere a um Pix comum (`FR01`).
          - `MED_PIX_AUTOMATICO`: reembolso total ou parcial ao participante do usuário pagador no âmbito do MED (Mecanismo Especial de Devolução) para o Pix Automático pela utilização de recursos próprios para ressarcimento do usuário pagador.(`REFU`);

        Os valores de devoluções são sempre limitados aos valores máximos a seguir:
        - Pix comum: o valor da devolução é limitado ao valor do próprio Pix (a natureza nesse caso pode ser: ORIGINAL, MED_OPERACIONAL ou MED_FRAUDE);
        - Pix Saque: o valor da devolução é limitado ao valor da retirada (a natureza nesse caso deve ser: RETIRADA); e
        - Pix Troco: o valor da devolução é limitado ao valor relativo à compra ou ao troco:
          - Quando a devolução for referente à compra, o valor limita-se ao valor da compra (a natureza nesse caso deve ser ORIGINAL); e
          - Quando a devolução for referente ao troco, o valor limita-se ao valor do troco (a natureza nesse caso deve ser RETIRADA).

      enum:
        - "ORIGINAL"
        - "RETIRADA"
        - "MED_OPERACIONAL"
        - "MED_FRAUDE"
        - "MED_PIX_AUTOMATICO"
    Pix:
      type: "object"
      title: "Pix"
      required: ["endToEndId", "valor", "horario"]
      properties:
        endToEndId:
          $ref: "#/components/schemas/EndToEndId"
        txid:
          allOf:
            - $ref: "#/components/schemas/TxId"
            - pattern: "[a-zA-Z0-9]{1,35}"
        valor:
          type: "string"
          title: "Valor do Pix."
          pattern: "\\d{1,10}\\.\\d{2}"
          description: "Valor do Pix."
        componentesValor:
          type: "object"
          title: "Informações sobre o valor do Pix"
          description: |-
            O objetivo dessa estrutura é explicar os elementos de composição do valor do Pix, incluindo informações sobre as multas, juros, descontos e abatimentos quando o Pix for relativo a cobranças com vencimento.

            Regras da estrutura:
            - O `valor` do Pix é igual a: 
              - (`original.valor` + `saque.valor` + `troco.valor`) + `multa.valor` + `juros.valor` – `abatimento.valor` – `desconto.valor`
              considerando-se apenas os campos que estiverem presentes para cada tipo de cobrança pago.
            - As estruturas `saque` e `troco` só serão retornadas quando o Pix for relativo a um Pix Saque ou Pix Troco, respectivamente, e 
            as demais estruturas (`juros`, `multa`, `abatimento` e `desconto`) só serão pertinentes aos Pix de pagamentos das cobranças com vencimento.
            - Não pode haver simultaneamente uma subsestrutura do tipo `saque` e outra do tipo `troco`;
            - Não há restrição na ordem das subestruturas.

            Para o caso de um Pix Saque pode-se retornar `original` com valor=0.00 (zero) uma vez que a soma será respeitada, ou pode-se omitir a 
            subestrutura original. No caso de um Pix Troco ou de um pagamento de cobrança com vencimento a subsestrutura `original` vai sempre estar 
            presente.

            #### Exemplos válidos:
            Exemplo de preenchimentos válidos. 

            - **Pix para pagamento de cobrança imediata (sem saque ou troco).**
              ```
              ...
              "componentesValor": {
                "original": {
                  "valor": "100.00"
                } 
              }
              ...
              ```
            - **Pix Saque.**
              ```
              ...
              "componentesValor": {
                "saque": {
                  "valor": "100.00",
                  "modalidadeAgente": "AGFSS",
                  "prestadorDeServicoDeSaque": "12345678"
                } 
              }
              ...
              ```
            - **Pix para pagamento de cobrança imediata com saque (pode vir original.valor=0.00).**
              ```
              ...
              "componentesValor": {
                "original": {
                  "valor": "0.00"
                },
                "saque": {
                  "valor": "100.00",
                  "modalidadeAgente": "AGFSS",
                  "prestadorDeServicoDeSaque": "12345678"
                } 
              }
              ...
              ```
            - **Pix Troco.**
              ```
              ...
              "componentesValor": {
                "original": {
                  "valor": "80.00"
                },
                "troco": {
                  "valor": "20.00",
                  "modalidadeAgente": "AGTEC",
                  "prestadorDeServicoDeSaque": "12345678"
                } 
              }
              ...
              ```
            - **Pix para pagamento de cobrança imediata com troco (ordem não importa).**
              ```
              ...
              "componentesValor": {
                "troco": {
                  "valor": "20.00",
                  "modalidadeAgente": "AGTEC",
                  "prestadorDeServicoDeSaque": "12345678"
                },
                "original": {
                  "valor": "80.00"
                }
              }
              ...
              ```
            - **Pix para pagamento de cobrança com vencimento de R$100,00 considerando-se um atraso de 2 dias a uma multa de 3% e juros de 1% ao dia. O `valor` do Pix será R$105,00.**
              ```
              ...
              "componentesValor": {
                "original": {
                  "valor": "100.00"
                },
                "multa": {
                  "valor": "3.00"
                },
                "juros": {
                  "valor": "2.00"
                }
              }
              ...
              ```            
            #### Exemplos inválidos:
            Exemplos, não exaustivos, de preenchimentos inválidos.
            - **`original.valor` maior que 0.00 (zero) e `saque` juntos**
              ```
              ...
              "componentesValor": {
                "original": {
                  "valor": "80.00"
                },
                "saque": {
                  "valor": "20.00",
                  "modalidadeAgente": "AGFSS",
                  "prestadorDeServicoDeSaque": "12345678"
                } 
              }
              ...
              ```
            - **dois elementos de `saque`**
              ```
              ...
              "componentesValor": [
                "saque": {
                  "valor": "20.00",
                  "modalidadeAgente": "AGFSS",
                  "prestadorDeServicoDeSaque": "12345678"
                },
                "saque": {
                  "valor": "10.00",
                  "modalidadeAgente": "AGFSS",
                  "prestadorDeServicoDeSaque": "12345678"
                } 
              ]
              ...
              ```
            - **saque e troco simultaneamente**
              ```
              ...
              "componentesValor": {
                "original": {
                  "valor": "60.00"
                },
                "saque": {
                  "valor": "20.00",
                  "modalidadeAgente": "AGFSS",
                  "prestadorDeServicoDeSaque": "12345678"
                },
                "troco": {
                  "valor": "20.00",
                  "modalidadeAgente": "AGTEC",
                  "prestadorDeServicoDeSaque": "12345678"
                } 
              }
              ...
              ```
          anyOf:
            - $ref: "#/components/schemas/PixValorOriginal"
            - $ref: "#/components/schemas/PixValorSaque"
            - $ref: "#/components/schemas/PixValorTroco"
            - $ref: "#/components/schemas/PixValorJuros"
            - $ref: "#/components/schemas/PixValorMulta"
            - $ref: "#/components/schemas/PixValorAbatimento"
            - $ref: "#/components/schemas/PixValorDesconto"
        chave:
          type: "string"
          title: "Chave DICT do recebedor"
          description: |
            # Formato do campo chave

            * Campo chave do recebedor conforme atribuído na respectiva PACS008.
            * Os tipos de chave podem ser: telefone, e-mail, cpf/cnpj ou EVP.
            * O formato das chaves pode ser encontrado na seção "Formatação das chaves do DICT no BR Code" do [Manual de Padrões para iniciação do Pix](https://www.bcb.gov.br/estabilidadefinanceira/pix).
          maxLength: 77
        horario:
          type: "string"
          format: "date-time"
          title: "Horário"
          description: "Horário em que o Pix foi processado no PSP."
        infoPagador:
          type: "string"
          title: "Informação livre do pagador"
          maxLength: 140
        devolucoes:
          type: "array"
          title: "Devoluções"
          items:
            $ref: "#/components/schemas/Devolucao"
    PixValorOriginal:
      type: "object"
      properties:
        original:
          type: "object"
          required: ["valor"]
          properties:
            valor:
              type: "string"
              title: "Valor original"
              description: "Valor original do Pix."
              pattern: "\\d{1,10}\\.\\d{2}"
    PixValorSaque:
      type: "object"
      properties:
        saque:
          type: "object"
          required: ["valor", "modalidadeAgente", "prestadorDoServicoDeSaque"]
          properties:
            valor:
              type: "string"
              title: "Valor do Saque Pix"
              description: "Valor do Saque Pix."
              pattern: "\\d{1,10}\\.\\d{2}"
            modalidadeAgente:
              type: "string"
              title: "Modalidade do Agente"
              description: |
                ##### Modalidade do Agente
                <table><tr><th>SIGLA</th><th>Descrição</th></tr><tr><td>AGTEC</td><td>Agente Estabelecimento Comercial</td></tr><tr><td>AGTOT</td><td>Agente Outra Espécie de Pessoa Jurídica ou Correspondente no País</td></tr><tr><td>AGPSS</td><td>Agente Facilitador de Serviço de Saque (<b>ATENÇÃO</b>: no mapeamento do campo da API Pix (AGPSS) para o campo 'modalidadeAgente', da pacs.008, o domínio a ser considerado é <b>AGFSS</b>)</td></tr><tr><td>AGFSS</td><td>Agente Facilitador de Serviço de Saque</td></tr></table>
              enum:
                - "AGTEC"
                - "AGTOT"
                - "AGPSS"
                - "AGFSS"
            prestadorDoServicoDeSaque:
              type: "string"
              title: "Facilitador de Serviço de Saque"
              pattern: "^[0-9A-Z]{8}$"
              description: "ISPB do Facilitador de Serviço de Saque"
    PixValorTroco:
      type: "object"
      properties:
        troco:
          type: "object"
          required: ["valor", "modalidadeAgente", "prestadorDoServicoDeSaque"]
          properties:
            valor:
              type: "string"
              title: "Valor do Troco Pix"
              description: "Valor do Troco Pix."
              pattern: "\\d{1,10}\\.\\d{2}"
            modalidadeAgente:
              type: "string"
              title: "Modalidade do Agente"
              description: |
                ##### Modalidade do Agente
                <table><tr><th>SIGLA</th><th>Descrição</th></tr><tr><td>AGTEC</td><td>Agente Estabelecimento Comercial</td></tr><tr><td>AGTOT</td><td>Agente Outra Espécie de Pessoa Jurídica ou Correspondente no País</td></tr></table>
              enum:
                - "AGTEC"
                - "AGTOT"
            prestadorDoServicoDeSaque:
              type: "string"
              title: "Facilitador de Serviço de Saque"
              pattern: "^[0-9A-Z]{8}$"
              description: "ISPB do Facilitador de Serviço de Saque"
    PixValorJuros:
      type: "object"
      properties:
        juros:
          type: "object"
          required: ["valor"]
          properties:
            valor:
              type: "string"
              title: "Valor relativo aos juros."
              description: "Valor dos juros."
              pattern: "\\d{1,10}\\.\\d{2}"
    PixValorMulta:
      type: "object"
      properties:
        multa:
          type: "object"
          required: ["valor"]
          properties:
            valor:
              type: "string"
              title: "Valor relativo a multa."
              description: "Valor da multa."
              pattern: "\\d{1,10}\\.\\d{2}"
    PixValorDesconto:
      type: "object"
      properties:
        desconto:
          type: "object"
          required: ["valor"]
          properties:
            valor:
              type: "string"
              title: "Valor relativo a desconto."
              description: "Valor do desconto."
              pattern: "\\d{1,10}\\.\\d{2}"
    PixValorAbatimento:
      type: "object"
      properties:
        abatimento:
          type: "object"
          required: ["valor"]
          properties:
            valor:
              type: "string"
              title: "Valor relativo a abatimento."
              description: "Valor do abatimento."
              pattern: "\\d{1,10}\\.\\d{2}"
    Devolucao:
      type: "object"
      title: "Devolução"
      required: ["id", "rtrId", "valor", "horario", "status"]
      properties:
        id:
          $ref: "#/components/schemas/DevolucaoId"
        rtrId:
          type: "string"
          title: "RtrId"
          description: "ReturnIdentification que transita na PACS004."
          example: "D12345678202009091000abcde123456"
          pattern: "[a-zA-Z0-9]{32}"
          minLength: 32
          maxLength: 32
        valor:
          type: "string"
          title: "Valor a devolver."
          pattern: "\\d{1,10}\\.\\d{2}"
          description: "Valor a devolver."
        natureza:
          $ref: "#/components/schemas/DevolucaoNatureza"
        descricao:
          type: "string"
          title: "Mensagem ao pagador relativa à devolução."
          maxLength: 140
          description: "O campo `descricao`, opcional, determina um texto a ser apresentado ao pagador contendo informações sobre a devolução. Esse texto será preenchido, na pacs.004, pelo PSP do recebedor, no campo RemittanceInformation. O tamanho do campo na pacs.004 está limitado a 140 caracteres."
        horario:
          type: "object"
          properties:
            solicitacao:
              type: "string"
              format: "date-time"
              title: "Horário de solicitação"
              description: "Horário no qual a devolução foi solicitada no PSP."
            liquidacao:
              type: "string"
              format: "date-time"
              title: "Horário de liquidacao"
              description: "Horário no qual a devolução foi liquidada no PSP."
        status:
          type: "string"
          title: "Status"
          description: "Status da devolução."
          enum: ["EM_PROCESSAMENTO", "DEVOLVIDO", "NAO_REALIZADO"]
        motivo:
          type: "string"
          title: "Descrição do status."
          description: |
            # Status da Devolução

            Campo opcional que pode ser utilizado pelo PSP recebedor para detalhar os motivos
            de a devolução ter atingido o status em questão.
            Pode ser utilizado, por exemplo, para detalhar o motivo de a devolução não ter sido realizada.
          maxLength: 140
````

### 4.4 字段说明（按 schema 归纳）

#### `pix[]` 元素（`Pix`）

| 字段 | 类型 | 必填 | 约束/说明 |
|---|---|---|---|
| `endToEndId` | string | **是** | `pattern: "[a-zA-Z0-9]{32}"`，`minLength: 32`，`maxLength: 32`；PACS002/PACS004/PACS008 的 EndToEndIdentification |
| `txid` | string | 否 | `allOf`：`TxId`（`pattern: "[a-zA-Z0-9]{26,35}"`）+ `pattern: "[a-zA-Z0-9]{1,35}"`；实际有效长度 26–35。callback 只对 txid 关联的 Pix 触发，但 schema 仍把它标为可选 |
| `valor` | string | **是** | `pattern: "\\d{1,10}\\.\\d{2}"`；十进制字符串，两位小数；不是整数分 |
| `componentesValor` | object | 否 | 由 `original`/`saque`/`troco`/`juros`/`multa`/`abatimento`/`desconto` 这些子结构通过 `anyOf` 组合；见下 |
| `chave` | string | 否 | 收款方的 DICT 密钥，`maxLength: 77`；官方两个 webhook 示例里都没有它 |
| `horario` | string (date-time) | **是** | "Horário em que o Pix foi processado no PSP" |
| `infoPagador` | string | 否 | `maxLength: 140`；付款方自由文本，不是结构化付款人身份 |
| `devolucoes` | array of `Devolucao` | 否 | 该 Pix 的退款列表；见下 |

（来源：<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L8153-L8359>）

#### `componentesValor` 的子结构

| 子结构 | 必填子字段 | 说明 |
|---|---|---|
| `original.valor` | `valor` | 原始 Pix 金额（string，两位小数） |
| `saque.valor` + `saque.modalidadeAgente` + `saque.prestadorDoServicoDeSaque` | 三者都必填 | `modalidadeAgente` ∈ `AGTEC`、`AGTOT`、`AGPSS`、`AGFSS`；`prestadorDoServicoDeSaque` 为 `^[0-9A-Z]{8}$`（ISPB，2.9 起允许字母数字） |
| `troco.valor` + `troco.modalidadeAgente` + `troco.prestadorDoServicoDeSaque` | 三者都必填 | 该子结构的 enum 在 2.10.0 只有 `AGTEC`、`AGTOT`（注意与 `saque` 的 enum 不同） |
| `juros.valor` | `valor` | 利息 |
| `multa.valor` | `valor` | 罚款 |
| `abatimento.valor` | `valor` | 减免 |
| `desconto.valor` | `valor` | 折扣 |

（来源：<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L8555-L8668>）

#### `Devolucao`

| 字段 | 类型 | 必填 | 约束/说明 |
|---|---|---|---|
| `id` | string | **是** | `DevolucaoId`：`pattern: "[a-zA-Z0-9]{1,35}"`；由客户端生成，用来唯一标识一笔 devolução；同一 `e2eid` 下唯一 |
| `rtrId` | string | **是** | `pattern: "[a-zA-Z0-9]{32}"`，`minLength`/`maxLength` 32；PACS004 的 ReturnIdentification。示例以 `D` 开头，但 schema 只保证 32 位字母数字 |
| `valor` | string | **是** | `pattern: "\\d{1,10}\\.\\d{2}"`；退款金额，两位小数 |
| `natureza` | string | 否 | 2.10.0 enum：`ORIGINAL`、`RETIRADA`、`MED_OPERACIONAL`、`MED_FRAUDE`、`MED_PIX_AUTOMATICO`；2.11.0-rc1 把 `MED_PIX_AUTOMATICO` 标为 deprecated，将在下一 major 移除 |
| `descricao` | string | 否 | `maxLength: 140`；给付款方看的退款说明 |
| `horario` | object | **是**（对象本身） | 子字段 `solicitacao`（date-time，可选）、`liquidacao`（date-time，可选）；schema 没有要求至少一个子字段 |
| `status` | string | **是** | enum：`EM_PROCESSAMENTO`、`DEVOLVIDO`、`NAO_REALIZADO` |
| `motivo` | string | 否 | `maxLength: 140`；PSP 用来详细说明状态原因 |

（来源：<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L8669-L8723>）

#### 关于 `pagador`

- **callback 的 `Pix` 对象没有 `pagador` 字段**。`Pix` 的属性只有上表这些；`pagador` 在 2.10.0 只出现在 `DadosPagadorRec`（Pix Automático 的 recorrência 数据结构）中，不在 Pix callback 中（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L5162-L5183>）。
- `GET /pix` 有 `cpf`/`cnpj` **过滤参数**（按付款方文档过滤），但返回的 `Pix` 对象并不包含付款方 CPF/CNPJ（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L1689-L1710>；`Pix` schema L8153-L8359）。也就是说，可以用付款方文档"筛选是否有这笔收款"，但不能从响应里读回该文档。
- 付款方身份只能从 `infoPagador` 自由文本（最多 140 字符，可能是电话/订单号，不能当结构化 CPF/CNPJ）或通过 `txid` 再查 `GET /cob/{txid}` 的 `devedor`（如果该 Pix 关联了带 `devedor` 的 cobrança，且客户端有 `cob.read`）来补充。后者不是 webhook payload 的一部分，是额外的 API 调用。

### 4.5 devolução 对象与状态值

- `status` 只有三个值：`EM_PROCESSAMENTO`、`DEVOLVIDO`、`NAO_REALIZADO`（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L8708-L8715>）。
- 手册对三个状态的定义：
  - `EM_PROCESSAMENTO`: "indica que a devolução foi solicitada, mas ainda está em processamento no SPI"；
  - `DEVOLVIDO`: "indica que a devolução foi liquidada pelo SPI"；
  - `NAO_REALIZADO`: "indica que a devolução não pode ser realizada em função de algum erro durante a liquidação (exemplo: saldo insuficiente)"（Manual 2.10.0, §4, III）。
- **最终状态**只有 `DEVOLVIDO` 和 `NAO_REALIZADO`；callback 在 devolução 达到这两个状态时触发（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2064-L2066>）。`EM_PROCESSAMENTO` 不是最终状态。
- 一笔 Pix 可以有多笔 devolução，但**所有 devolução 的金额之和不能超过原 Pix 的 `valor`**（`DevolucaoSolicitada.valor` 描述；<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L8779-L8799>；错误违例 L624-L626）。
- 请求 devolução 有 **90 天窗口**："hoje estabelecida como 90 dias desde a data de liquidação original do pix"（错误违例；<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L628-L631>）。这是请求侧的限制，不是 callback 的限制，但对 pixhist 生成退款记录有影响。
- `PUT /pix/{e2eid}/devolucao/{id}` 的请求体 `DevolucaoSolicitada` 只有 `valor` 必填，`natureza`（`ORIGINAL`/`RETIRADA`）和 `descricao` 可选（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L8779-L8801>）。
- `Devolucao.horario` 的 `solicitacao` 和 `liquidacao` 都可能缺失；不能假设 `DEVOLVIDO` 一定带 `liquidacao`。
- callback 的 `devolucoes` 数组**也可能包含 `EM_PROCESSAMENTO`**（例如收到 Pix 的通知里已经带了一笔正在处理的退款）；不要假设 callback 里只出现最终状态，只在 `DEVOLVIDO` 时记 out。

### 4.6 重试与投递保证

**规范没有给出任何重试或投递保证。** 原文只有：

- "O SLA específico a ser definido no contexto dos acionamento dos callbacks fica a cargo de cada PSP recebedor."（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2066-L2070>）
- "Orienta-se, no entanto, que o SLA seja definido dentro de um limite razoável tendo em vista que a expectativa é que o callback seja um aviso 'on-line' da ocorrência do pagamento."（L2070-L2073）
- "é possível agrupar Pix associados a uma mesma chave para economizar acionamentos múltiplos."（L2073-L2076）

这里的 "deve ser acionado" 是对 PSP 的功能性要求，不等于对接收方的投递保证；SLA 和可靠性仍由各 PSP 决定。

OAS 没有定义：

- 失败后的重试次数、退避算法、超时时间、最大重试窗口；
- 投递顺序、是否会重复投递、是否至少一次（at-least-once）或恰好一次（exactly-once）；
- 接收方返回非 `200` 时 PSP 的行为；
- 死信/补偿机制；
- callback 的签名/HMAC/事件 id。

因此工程上只能把 webhook 当作**尽力而为的低延迟通知**，不能当作事实源（source of truth）。真正的事实源应是 `GET /pix`（见第 5 节）。接收方必须：

- 以 `endToEndId`（以及 devolução 的 `rtrId`）做幂等；
- 容忍同一个 Pix 在初次收款和 devolução 最终状态时重复出现；
- 容忍一个 POST 里多个 Pix、乱序、重复；
- 尽快返回 `200`，把持久化和业务处理放到异步队列，避免 PSP 超时（超时值未规范，见第 9 节）；
- 用轮询补全 webhook 丢失/延迟的部分。

## 5. 查询已收 Pix

### 5.1 `GET /pix`

- 方法/路径：`GET /pix`；OAuth scope `pix.read`；摘要 "Consultar Pix recebidos"；描述 "Endpoint para consultar Pix recebidos"（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L1680-L1710>）。
- 查询参数：

| 参数 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `inicio` | string (date-time) | **是** | `Inicio` schema：过滤"data de criação" >= `inicio`；RFC 3339 |
| `fim` | string (date-time) | **是** | `Fim` schema：过滤"data de criação" <= `fim`；RFC 3339 |
| `txid` | string | 否 | `TxId` + `pattern: "[a-zA-Z0-9]{1,35}"`；按 txid 过滤 |
| `txIdPresente` | boolean | 否 | 过滤是否存在 txid |
| `devolucaoPresente` | boolean | 否 | 过滤是否存在 devolução |
| `finalidadeMED` | boolean | 否 | 2.10.0 新增；按 MED 目的过滤（changelog: "Inclusão do parâmetro de consulta `finalidadeMED` no endpoint `GET /pix`"） |
| `cpf` | string | 否 | `pattern: "/^\\d{11}$/"`；按付款方 CPF 过滤；不能与 `cnpj` 同时使用 |
| `cnpj` | string | 否 | `pattern: "^[0-9A-Z]{14}$"`；按付款方 CNPJ 过滤；不能与 `cpf` 同时使用 |
| `paginacao.paginaAtual` | int32 | 否 | 最小 0，默认 0 |
| `paginacao.itensPorPagina` | int32 | 否 | 1–1000，默认 100；只有最后一页可以更少 |

（来源：<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L1680-L1710>；分页参数定义 L9067-L9090）

- 响应 schema 是 `PixConsultados`：`parametros`（`ParametrosConsultaPix`，回显查询条件与分页）和 `pix`（`Pix` 数组）。`ParametrosConsultaPix` 自身 required 是 `inicio`、`fim`、`paginacao`，并包含 `txid`、`txIdPresente`、`devolucaoPresente`、`finalidadeMED`、`cpf`、`cnpj`（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L8881-L8921>）。
- `Paginacao` 响应对象：`paginaAtual`、`itensPorPagina`、`quantidadeDePaginas`、`quantidadeTotalDeItens`，四个都 required（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L8980-L9015>）。
- **注意 schema 缺陷**：`PixConsultados.required` 写的是 `["parametros", "cobs"]`，但实际属性名是 `pix`，官方示例也用 `pix`（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L8941-L8952>；示例 L4236-L4252）。严格按 required 校验会误判合法响应。

### 5.2 `GET /pix/{e2eid}`

- `GET /pix/{e2eid}`，scope `pix.read`；path 参数 `e2eid` 使用 `EndToEndId`（32 位字母数字）；返回单个 `Pix`；找不到返回 `404`（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L1646-L1679>）。
- 返回的 `Pix` 可能带 `devolucoes` 数组；`EM_PROCESSAMENTO` 的 devolução 也可能出现在这里（即使 callback 只在最终状态触发）。

### 5.3 最大时间窗口、分页与保留期

- **规范没有规定 `GET /pix` 的最大查询窗口**。OAS 只要求 `inicio`/`fim` 必填；错误 `PixConsultaInvalida` 列出的违例只有：参数不符合 schema、`fim` 早于 `inicio`、`cpf` 和 `cnpj` 同时填、`paginacao.paginaAtual` 为负、`paginacao.itensPorPagina` 为负（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L602-L615>）。没有"最多 N 天"的规则。
- 官方示例使用 24 小时窗口（`2020-04-01T00:00:00Z` 到 `2020-04-01T23:59:59Z`），但这只是示例，不是上限（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L4236-L4245>）。
- 分页上限是每页 **1000** 条，默认 **100**；`paginaAtual` 从 **0** 开始（L9067-L9090）。
- **数据保留期**（`GET /pix` 能回溯多久）规范没有写；各 PSP 可能不同，见第 9 节。
- `Inicio`/`Fim` 的 schema 描述写的是"data de criação"（records whose creation date ...），但 Pix 对象的时间字段只有 `horario`（"Horário em que o Pix foi processado no PSP"）。对 Pix 来说，过滤实际对应的应是 `horario`；这是文档歧义，见第 8 节。
- `GET /pix` 不返回账户 id；`chave` 是可选字段。多账户/多 key 时无法从响应可靠归属账户（见文末 Implications for pixhist）。

## 6. OAuth2 scopes

- OAS 的 `securitySchemes.OAuth2` 是 `type: oauth2`，`flows.clientCredentials`，`tokenUrl: https://pix.example.com/oauth/token`（占位；每个 PSP 有自己的 Authorization Server）。完整 scope 列表（2.10.0）如下（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2871-L2907>）：

| scope | 含义 |
|---|---|
| `cob.write` / `cob.read` | 修改/查询 immediate cobranças |
| `cobr.write` / `cobr.read` | 修改/查询 recurring cobranças（Pix Automático） |
| `rec.write` / `rec.read` | 修改/查询 recorrências |
| `solicrec.write` / `solicrec.read` | 修改/查询 recorrência 确认请求 |
| `cobv.write` / `cobv.read` | 修改/查询 cobranças com vencimento |
| `lotecobv.write` / `lotecobv.read` | 修改/查询 cobranças com vencimento 批次 |
| `pix.write` / `pix.read` | 修改/查询 Pix（`pix.write` 用于发起 devolução） |
| `webhook.read` / `webhook.write` | 查询/配置 Pix webhook |
| `webhookrec.read` / `webhookrec.write` | 查询/配置 recorrência webhook |
| `webhookcobr.read` / `webhookcobr.write` | 查询/配置 cobrança recorrente webhook |
| `payloadlocation.write` / `payloadlocation.read` | 修改/查询 payload locations |
| `payloadlocationrec.write` / `payloadlocationrec.read` | 修改/查询 recorrência payload locations |

- 2.11.0-rc1 额外增加 `webhookcob.read`/`webhookcob.write`、`webhookcobv.read`/`webhookcobv.write`（<https://github.com/bacen/pix-api/blob/2.11.0-rc1/openapi.yaml#L3100-L3135>）。
- **callback 本身不需要 scope**：OAS callback 写 `security: []`（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2059>）；接收方不能用 OAuth token 来认证 PSP。
- 认证流程要求：OAuth2 **client credentials** + mTLS；client certificate 绑定 token（RFC 8705 §3）；Resource Server 校验 token 绑定的证书 thumbprint 与 TLS 客户端证书一致（proof-of-possession）（Manual 2.10.0, Anexo II §3.1, item 2）。
- 对 pixhist 来说，最小只读组合是 `pix.read` + `webhook.read`；要注册 webhook 需要 `webhook.write`；如果要做付款方补充查询（`GET /cob/{txid}`）需要 `cob.read`；如果要主动发起 devolução 才需要 `pix.write`。

## 7. mTLS 与 TLS 要求

### 7.1 API 连接（客户端 → PSP）

- **TLS 1.2 或更高**，且只允许满足 **forward secrecy** 的 cipher suites："A conexão à API deve ser criptografada utilizando o protocolo TLS versão 1.2 ou superior, permitindo apenas cipher suites que atendam ao requisito de forward secrecy."（Manual 2.10.0, Anexo II §3.1, item 1；PDF）。
- **OAuth2 + mTLS**：PSP 必须实现 OAuth 2.0（RFC 6749）with TLS mútuo（mTLS，RFC 8705）；Authorization Server 和 Resource Server 都要 mTLS；使用 **Client Credentials Flow**（Manual 2.10.0, Anexo II §3.1, item 2）。
- **客户端证书**：可以由 PSP 自己签发，也可以由外部 CA 签发；**不接受客户端自签名证书**："Os certificados digitais dos clientes da API poderão ser emitidos pelo próprio PSP ou por ACs externas, conforme definido por cada PSP. Não deverão ser aceitos certificados auto-assinados pelo cliente."（item 2a）。
- **证书绑定**：Authorization Server 必须实现 "Client Certificate-Bound Access Tokens"（RFC 8705 §3）；Resource Server 必须确认 access token 关联的证书 thumbprint 与 TLS 握手使用的客户端证书一致（item 2c–2d）。
- **client_ID 绑定 CPF/CNPJ**：只能访问该 CPF/CNPJ 名下账户（item 8）。
- 每个 PSP 有自己的 Authorization Server 和 Resource Server，token URL 和证书信任链都是 PSP 特定的，不是 BCB 中央端点（item 2b；OAS 的 `tokenUrl` 只是占位）。

### 7.2 Webhook 回调（PSP → 接收方）

- OAS callback 描述："Este serviço está protegido por uma camada de autenticação mTLS."（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2066-L2068>）。
- 手册 §3.1 item 9："Para a funcionalidade de webhooks, as notificações oriundas do PSP recebedor ao usuário recebedor trafegarão utilizando um canal mTLS. a. Recomenda-se que os certificados utilizados para autenticação mútua no canal TLS do webhook sejam os mesmos da API Pix. De todo modo, não há objeção quanto à utilização de outros certificados, mediante acordo entre o PSP e o usuário recebedor."（Manual 2.10.0, Anexo II §3.1, item 9；PDF）。
- 因此：
  - **mTLS 是强制的**；双方都要出示证书（PSP 作为 TLS 客户端，接收方作为 TLS 服务器；或按双方约定）。
  - **证书来源没有 BCB 统一规定**：可以复用 API Pix 的证书，也可以按 PSP 与用户的双边协议使用其他证书；规范没有给 webhook 接收方的 CA、证书 profile、SAN、有效期或轮换要求。
  - **TLS 1.2+ / forward secrecy 的明文只针对"API 连接"**（§3.1 item 1），没有在 item 9 里对 webhook 重复；但既然要求 mTLS，实际必须使用 TLS（合理推断为 TLS 1.2+，见第 9 节）。
  - **规范没有定义 OAuth、HMAC 或签名**；callback 的 `security: []`。如果接收方在反向代理处终止 TLS 而没有验证客户端证书，payload 可以被伪造。
  - `webhookUrl` 的 schema 只校验 `format: uri`，不强制 `https`；但 mTLS + HTTPS 是实际前提（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L5184-L5192>）。
- 接收方需要（工程推断，非规范明文）：提供 PSP 信任的服务器证书；请求并验证 PSP 的客户端证书；支持 TLS 1.2+ 和 forward-secrecy cipher；在代理层保留客户端证书验证结果；按 PSP 做证书轮换；限制来源/速率；不要依赖 IP 白名单（规范未定义 PSP 出口 IP）。

## 8. 规范缺陷、歧义与实现风险

以下都是我在 2.10.0（以及 2.11.0-rc1 对照）中直接观察到的文本/示例问题，不是猜测。

1. **`PixConsultados.required` 写错**：required 是 `["parametros", "cobs"]`，但属性名是 `pix`；官方 `getPix1` 示例也用 `pix`。严格 JSON Schema 校验会拒绝合法响应（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L8941-L8952>）。
2. **`WebhookPixBody` 不是完整 object schema**：没有 `type: object`，没有 `required: ["pix"]`；`pix` 在 schema 上可选。语义上必须有，但校验器不能依赖 required（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L4791-L4806>）。
3. **`pixWebhook1` 示例的 `devolucoes` 是对象，不是数组**：示例写 `devolucoes: {id: ..., rtrId: ...}`，而 `Pix.devolucoes` 的 schema 是 `type: array`；`getPix1`/`pixResponse1` 示例用的是数组。接收方应容忍两种形态或按 schema 归一化（示例 L4058-L4071 vs schema L8355-L8359）。
4. **`WebhookCompleto` 要求 `cnpj`，但官方响应示例返回 `chave`**：`WebhookCompleto.required` 包含 `cnpj`，而 `webhookResponse1` 示例是 `{webhookUrl, chave, criacao}`，没有 `cnpj`；`cnpj` 的描述还是"Filtro pelo CNPJ do devedor. Não pode ser utilizado ao mesmo tempo que o CPF."，与 webhook 注册请求体（只有 `webhookUrl`）不一致。这看起来是历史遗留/copy-paste（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L5193-L5211>；示例 L4052-L4056）。
5. **`chave` 在 callback 里是可选的，但 webhook 是按 key 注册的**：官方两个 webhook 示例都省略了 `chave`；如果多个 key 共用一个接收 URL，且 PSP 不发送 `chave`，接收方无法路由到账户。规范也没有把 `chave` 标为 required（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L8330-L8345>；示例 L4058-L4080）。
6. **`txid` 在 `Pix` schema 里是可选的，但 callback 只对 txid 关联的 Pix 触发**：语义上应该必填，schema 没有；不要用"txid 一定存在"来写死（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2059-L2064>；`Pix` L8153-L8165）。
7. **`Inicio`/`Fim` 的"data de criação"与 Pix 的 `horario` 不一致**：`Inicio`/`Fim` 描述是"registros cuja data de criação..."，但 Pix 没有 creation date，只有 `horario`（processed at PSP）。实际过滤语义需要按 PSP 验证（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L9057-L9066>；`Pix.horario` L8346-L8351）。
8. **`Devolucao.horario` 是 required 对象，但子字段全可选**：可以出现 `"horario": {}`；不要假设 `solicitacao`/`liquidacao` 一定存在（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L8692-L8707>）。
9. **`rtrId` 和 `endToEndId` 的 OAS pattern 比 pixhist 合同的 regex 宽**：OAS 只要求 32 位字母数字；pixhist 合同要求 `^[ED][0-9]{8}[0-9]{12}[A-Za-z0-9]{11}$`。API 返回的 id 在示例里符合合同，但 OAS 并不保证结构化前缀。用合同 regex 严格拒绝 API 数据有风险（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L4856-L4867>；合同 `docs/CONTRACT.md`）。
10. **2.11.0-rc1 的 scope 笔误**：`PUT /webhookcobv` 的 security 写 `webhookcobV.write`（大写 V），而 `securitySchemes` 定义的是 `webhookcobv.write`（<https://github.com/bacen/pix-api/blob/2.11.0-rc1/openapi.yaml#L2480-L2490>；scopes L3120-L3135）。这是 rc 文本问题，但说明 scope 名称要以 securitySchemes 为准。
11. **`Pix` 没有 `pagador`**：`cpf`/`cnpj` 只能作为查询过滤，不能从响应读回付款方文档；`infoPagador` 是自由文本。不要把 `cpf` 过滤当成"响应里会有付款方 CPF"（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L1689-L1710>；`Pix` L8153-L8359）。
12. **`GET /pix` 没有账户 id**：`Pix` 对象没有 `account_id`；`chave` 可选。多账户/多 key 时，轮询结果无法可靠归属账户（`Pix` L8153-L8359；`GET /pix` L1680-L1746）。
13. **`WebhookPixBody` 的 `example` 结构不是实际 JSON**：它用 `allOf` + `$ref` 指向 `examples/pixWebhook1/value` 等，属于 OAS 示例复用写法；不是可以直接复制为请求体的完整示例。构造请求体应以 `Pix` schema 为准（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L4798-L4806>）。
14. **`GET /webhook` 的 `inicio`/`fim` 是可选参数**，但 `ParametrosConsultaWebhooks` 里没有 required；与 `GET /pix` 的必填不同。实现时不要混用（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L2127-L2145>；L8922-L8940）。
15. **手册与 OAS 对 `GET /pix` 的 `inicio`/`fim` 是否必填说法不一致**：手册的用例写 "Podem ser informados parâmetros para limitar a consulta temporalmente (parâmetros início e 'fim' podem ser usados)."（Manual 2.10.0, §6.5.1），语气是可选；OAS 2.10.0 把两者都标为 `required: true`（<https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml#L1684-L1695>）。实现应以 OAS 的必填为准，但要对 PSP 可能接受缺省值保持兼容（未确认）。

## 9. 无法从一手来源确认的事项

以下事项我在 BCB 的 OpenAPI 2.10.0、v2.10.0 手册、IN 769 和 Regulamento 中没有找到明文；标记为**未确认**，不要当成事实写进产品合同：

1. **`GET /pix` 的最大查询窗口**：规范没有上限，也没有默认值；各 PSP 是否额外限制（例如 30/90 天）未确认。
2. **`GET /pix` 的数据保留期**：能回溯多久、历史数据是否永久可查，未确认。
3. **Webhook 的重试策略**：失败后是否重试、重试次数/退避/超时/最大窗口，未确认；OAS 明确把 SLA 交给 PSP。
4. **Webhook 的投递语义**：是否至少一次、是否可能重复、是否保证顺序、失败是否进入死信，未确认。
5. **接收方返回非 200 时 PSP 的行为**：未定义。
6. **Webhook 接收方的证书细节**：CA、证书 profile、SAN、有效期、轮换、PSP 如何验证接收方证书、接收方如何验证 PSP 客户端证书，均未在 BCB 文档中统一规定；属于 PSP 与用户的双边协议。
7. **Webhook 的 TLS 版本/cipher 明文**：TLS 1.2+ 和 forward secrecy 只写在"API 连接"；webhook 只写了 mTLS，未重复版本要求。
8. **PSP 是否总是发送 `chave`**：schema 可选，官方示例省略；实际行为未确认。
9. **PSP 是否总是发送 `txid`**：callback 只对 txid 关联 Pix 触发，但 `Pix.txid` 在 schema 可选；实际是否总带未确认。
10. **PSP 是否批量/单条发送**：规范允许批量，未规定批量上限、单条还是多条。
11. **`pagador` 或额外字段是否在真实 callback 中出现**：schema 没有；OAS 允许新增响应字段（向后兼容），所以真实 PSP 可能加字段，未确认。
12. **`GET /pix` 是否跨该持有人在同一个 PSP 的所有账户**：规范只说 client_ID 绑定 CPF/CNPJ、只能访问该持有人账户；是否一个凭据覆盖多账户、响应是否混合多账户，未确认。
13. **每个 PSP 是否都提供 API Pix、是否对 PF 个人账户开放**：法规只规定"提供 API Pix 时至少覆盖 immediate cobrança"，实际产品覆盖是合同问题，未确认。
14. **2.11.0 正式版是否已发布**：截至 2026-12-07，GitHub tags/releases 和 `master` 的 `info.version` 仍显示 `2.11.0-rc1`，没有观察到 `2.11.0` 正式 tag；不排除 BCB 已通过其他渠道公告而 GitHub 尚未同步。
15. **`webhookUrl` 是否必须 HTTPS**：schema 只写 `format: uri`；mTLS 实际上要求 TLS，但 OAS 没有 `https` 强制。
16. **双斜杠 `//pix` 的处理**：注册 URL 以 `/` 结尾时 PSP 是否规范化，未确认。

## 10. 参考来源

### 规范与发布

- API Pix OpenAPI 2.10.0: <https://github.com/bacen/pix-api/blob/2.10.0/openapi.yaml>（tag `2.10.0`，commit `3d1b6997a397c745a5bc4c0e53c6abc835fe89db`）
- API Pix OpenAPI 2.11.0-rc1: <https://github.com/bacen/pix-api/blob/2.11.0-rc1/openapi.yaml>（commit `f34b6ff4f8ff861c91c6c89a03db49838e230bc5`）
- Release 2.10.0: <https://github.com/bacen/pix-api/releases/tag/2.10.0>
- Release 2.11.0-rc1: <https://github.com/bacen/pix-api/releases/tag/2.11.0-rc1>
- 2.10.0 changelog: <https://github.com/bacen/pix-api/blob/2.10.0/changelog.md>
- 2.11.0-rc1 changelog: <https://github.com/bacen/pix-api/blob/2.11.0-rc1/changelog.md>
- README（当前 release）: <https://github.com/bacen/pix-api/blob/2.10.0/readme.md>

### BCB 手册与法规

- Manual de Padrões para Iniciação do Pix v2.10.0: <https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf>
- IN BCB nº 769/2026（公布 v2.10.0）: <https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?numero=769&tipo=Instru%C3%A7%C3%A3o%20Normativa%20BCB>
- Regulamento do Pix（Resolução BCB nº 1/2020 及修订）: <https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?numero=1&tipo=Resolu%C3%A7%C3%A3o%20BCB>
- Regulamento 的机器可读文本（BCB API）: <https://www.bcb.gov.br/api/conteudo/app/normativos/exibenormativo?p1=Resolu%C3%A7%C3%A3o%20BCB&p2=1>
- Manual de Segurança do SFN, Vol. II（Segurança do Pix）v6.01: <https://www.bcb.gov.br/content/estabilidadefinanceira/cedsfn/Manual%20de%20Seguran%C3%A7a%20do%20SFN%20-%20Vol.II%20-%20v6.01.pdf>（该手册脚注 36 明确 API Pix 的安全要求以 Manual de Padrões 为准）

### 项目合同

- pixhist `docs/CONTRACT.md`（本报告的 `e2e_id`/`rtrId`/`direction` 对照对象）：本地路径 `docs/CONTRACT.md`。

## Implications for pixhist

以下是基于上述一手事实的**产品/实现结论**；标"推断"的地方不是 BCB 明文。

### 连接器定位

- **BCB API Pix 不是一个全国性聚合 API**，而是每个 PSP 向自己的 recebedor 客户提供的 API。pixhist 不能用一个端点拿到用户在多家银行的数据；每个 PSP、每个 CPF/CNPJ 都需要单独授权、单独 OAuth2 凭据、单独 mTLS 证书、单独 webhook 注册。UI 上应把 `bcb_pix_webhook`/`api` 连接器描述为"按 PSP 逐个接入"，而不是"接入 BCB"。
- **只覆盖收款，不覆盖付款**。`GET /pix` 只返回收到的 Pix；API 没有发送 Pix 或列出已发送 Pix 的端点。pixhist 的 `direction=out` 不能靠 BCB API 连接器获得（除非是已收 Pix 的 devolução）。出账必须依赖 Open Finance、comprovante 或其他 connector。
- **第三方软件是允许的**，但必须使用用户自己的凭据（Manual 脚注 98）。pixhist 应提供"用户在自己的 PSP 开通 API Pix → 把 client_id/secret + 证书交给 pixhist → pixhist 代为调用"的 onboarding，并在合同/隐私政策中写清楚凭据归属和撤销方式。

### Webhook 接入

- **注册是按 chave 的；按端点形状，一个 chave 对应一个 webhook URL**（OAS 没有明文写"每个 key 最多一个"，但 `PUT`/`GET`/`DELETE` 都以 `chave` 为键，`GET /webhook/{chave}` 只返回一个对象）。pixhist 不能用"再加一个 webhook"的方式与用户已有的接收方并存；要么替换用户现有 webhook，要么让用户在自己的系统里把 callback 转发给 pixhist。产品必须明确提示这一点，否则会静默抢走用户现有集成的通知。
- **每个 chave 用不同的 `webhookUrl` 路径**（例如 `/hooks/bcb/{account_token}/{key_fingerprint}`），不要依赖 payload 里的 `chave` 来路由——`chave` 在 schema 里是可选的，官方示例也没带。`webhookUrl` 注册时去掉尾斜杠，PSP 会 POST 到 `{webhookUrl}/pix`。
- **`PUT /webhook/{chave}` 要求 chave 是用户自己的 DICT key**；pixhist 需要用户提供 key（API 没有"列出我的 keys"的端点），并且需要 `webhook.write` scope。
- **必须实现 mTLS 服务端**：为每个 PSP 准备其信任的服务器证书，验证 PSP 的客户端证书；TLS 1.2+、forward-secrecy cipher；不要在反向代理终止 TLS 后丢失客户端证书验证结果。如果部署环境做不到 mTLS，就不要把 webhook 端点直接暴露公网，改用用户侧转发。
- **规范没有定义 OAuth/HMAC/签名**：callback 的唯一规范认证是 mTLS。pixhist 仍应把 payload 当作不可信输入，校验 `endToEndId`/金额/时间，按 `(e2e_id, account_id)` 幂等，限制 body 大小和速率。
- **快速 200 + 异步处理**：PSP 超时值未规范，且没有重试保证；handler 应先把原始 JSON 持久化/入队，立即返回 200，再异步归一化。否则一次慢处理可能丢通知。

### 轮询与数据完整性

- **Webhook 只覆盖 txid 关联的收款**；普通转账（无 txid）不会通知。必须实现 `GET /pix` 轮询作为事实源：按 `inicio`/`fim` 分页拉取，使用重叠窗口（例如最近 N 天/小时）防漏，按 `endToEndId` 幂等合并。
- **没有最大窗口**，所以可以做大范围 backfill；但要按 PSP 的实际限制和保留期调整窗口（未确认，见第 9 节）。分页 `itensPorPagina` 最大 1000，响应有 `quantidadeDePaginas`/`quantidadeTotalDeItens`，应循环到最后一页。
- **`GET /pix` 不返回账户 id，`chave` 可选**：如果用户在同一 PSP 有多个账户/多个 key，轮询结果可能无法归属到 pixhist 的某个 `account_id`。建议：① 尽量让 PSP 为每个账户发独立凭据；或 ② 用 per-key webhook URL 做 webhook 路由；或 ③ 在无法归属时把该 connector 绑定到一个"PSP 汇总账户"，并在 `raw` 里保留 `chave` 供后续人工/规则映射。不要把"响应里一定有账户信息"写进实现。
- **403 不是临时错误**：OAS 明确说未开通的合同功能返回 `AcessoNegado`；重试没有意义，应提示用户去 PSP 开通对应 scope/产品。`503` 可以退避重试，但规范没有 `Retry-After`。

### 归一化到 pixhist 合同

- **金额**：`valor`/`devolucao.valor` 是 `"123.45"` 形式的**字符串**，不是整数分。解析时必须用十进制字符串→整数运算（去掉小数点，补两位），不要用 float；最大值 10 位整数 + 2 位小数。
- **时间**：`horario` 是 RFC 3339 date-time；映射到 `occurred_at`。devolução 优先用 `horario.liquidacao`，缺失时用收到 callback 的时间（并标记来源）；`horario.solicitacao` 不是结算时间。
- **e2e_id**：`endToEndId` 在 OAS 只保证 32 位字母数字；pixhist 合同的 `^[ED][0-9]{8}[0-9]{12}[A-Za-z0-9]{11}$` 更严格。建议连接器先按 OAS 的 32 位字母数字接收，再做合同校验；如果合同 regex 拒绝，记录为 `invalid_e2e_id` 并保留 raw，不要把整批丢掉。这个不一致应反馈给合同 owner（见第 8 节第 9 条）。
- **退款**：只在 `devolucao.status == "DEVOLVIDO"` 时创建 `kind=refund`、`direction=out` 的条目；`e2e_id` 用 `devolucao.rtrId`，`refund_of` 用 `pix.endToEndId`，`amount_cents` 用 `devolucao.valor`。`EM_PROCESSAMENTO` 不建条目（等最终状态）；`NAO_REALIZADO` 不建条目（钱没出去），但 raw 可保留。注意 `rtrId` 在 OAS 只保证 32 位字母数字，不要硬编码 `D` 前缀。
- **counterparty**：callback 没有 `pagador`；`infoPagador` 只是自由文本（≤140），不能当 CPF/CNPJ。若 `txid` 存在且有 `cob.read`，可额外 `GET /cob/{txid}` 取 `devedor`（如果 cobrança 创建时填了）来补 counterparty；否则 `counterparty` 应为 `null`/未知。产品 UI 要能显示"付款方未知"，不要伪造。
- **`description`**：可把 `infoPagador` 映射到 `description`（它是付款方留言），但要保留 `raw.infoPagador`；不要把 `txid` 当 description。
- **`txid`**：映射到 `txid` 字段；无 txid 的收款（轮询得到）为 `null`。
- **`chave`/`componentesValor`/`devolucoes`**：合同没有对应字段，放进 `raw`；`componentesValor` 对 Pix Saque/Troco 的拆分可用于报表，但 `amount_cents` 仍用总 `valor`。
- **方向**：webhook 和 `GET /pix` 的 Pix 都是 `direction=in`；devolução `DEVOLVIDO` 是 `direction=out`。没有任何 `out` 的普通 Pix 来源。
- **`source`**：webhook 用 `bcb_pix_webhook`；轮询用 `api`（按合同枚举）。同一个 `e2e_id` 可能先由 webhook 创建，后由轮询重复看到；合同 `duplicate`/`merged` 语义应能吸收。
- **重复/合并**：同一 Pix 可能因初始收款和 devolução 最终状态多次出现；`merged` 只填空字段，不会更新 `direction`/`amount_cents`/`occurred_at`。退款是独立条目，不要试图把 `devolucoes` 合并进原 Pix 条目。
- **`raw`**：保存完整 callback（含 `devolucoes`、`componentesValor`、`chave`、`infoPagador`）和轮询响应；这是后续补字段/审计的唯一来源。
- **幂等键**：`(e2e_id, account_id)`；devolução 用 `rtrId`（作为 `e2e_id`）。不要用 `txid` 做唯一键（一个 txid 可对应多笔 Pix，例如静态 QR 重复收款）。
- **失败处理**：单条 item 失败不要丢整批；合同要求 per-item `rejected` + `reason`。对 API 连接器，`invalid_e2e_id`/`invalid_amount` 应记录 raw 并告警，而不是静默丢弃。

### 产品与文档

- **在 UI/文档中明确覆盖范围**：BCB API 连接器只覆盖"通过 API Pix 收到的 Pix"，不覆盖已发送 Pix；webhook 只覆盖 txid 关联的收款；普通转账靠轮询；付款方身份通常不可得。
- **明确 onboarding 前置条件**：用户在 PSP 开通 API Pix；拿到 OAuth2 client_id/secret；拿到/注册 mTLS 证书；知道要监控的 chave；接受"一个 chave 对应一个 webhook URL（按端点形状）"的替换/转发约束。
- **明确安全边界**：pixhist 需要保管用户的 API 凭据和私钥；合同目前没有凭据存储模型（`Account` 只有 `connector` 枚举），需要在服务端增加加密存储/轮换/撤销流程。不要把这些凭据放进 `raw` 或日志。
- **证书轮换**：PSP 可能要求定期更换证书；pixhist 需要为每个连接器记录证书到期时间，并在到期前提醒用户。规范没有统一轮换周期（第 9 节）。
- **不要把 webhook 当实时账本**：由于没有重试保证，UI 上的"已收"应以轮询结果为准；webhook 只用于加速。对账/导出应以 `GET /pix` 的分页结果 + 本地去重为准。
- **合同层面需要反馈的缺陷**：`e2e_id` 正则比 OAS 严格；`rtrId` 可能不以 `D` 开头；`counterparty` 在 BCB 来源下通常为空；`raw` 必须保留 `chave` 才能做多 key 路由。这些应在 `docs/CONTRACT.md` 的 owner 处确认，而不是在本报告里改合同。
