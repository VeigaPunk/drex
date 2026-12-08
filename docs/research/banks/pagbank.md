# PagBank（PagSeguro）— DREX 兼容性侦察

调研日期：2026-12-07。范围：PagBank（PagSeguro Internet Instituição de Pagamento S.A.）一家机构；只读仓库，未使用任何凭据，未调用生产 API。本文所有事实均带来源 URL；无法确认的写在文末 **Unverified**，不凭记忆补全。

证据等级说明：

- **官方文档/官方 API 集合**：`developer.pagbank.com.br`、`status.pagbank.com.br`、PagBank 官方 Postman collection（`documenter.getpostman.com`，PagBank 员工在官方论坛中给出的链接）。
- **官方论坛回复**：`developer.pagbank.com.br/discuss/...`，PagBank 员工署名回复，按“官方论坛、非正式文档”看待。
- **公开样本**：政府/机构公开的 PagBank 收据 PDF（第三方上传，含真实交易数据；本文只取版式与标签）。
- **第三方聚合器文档**：Pluggy、Klavi、Openi 的公开覆盖页。

仓库已有条目：`docs/research/bank-apis-digital.md` §2.6、§3.2、§4（第 5-6 条）与 `docs/research/receipt-layouts.md` §2.11。本文**验证并扩展**这些条目，不复制；新增的关键结论是：PagBank 的 BCB 风格 **API Pix（Pix Bacen）** 实际存在且公开 API 集合可取得，`/transfers` 发送 Pix API 也有完整字段；EDI 的 `TX_ID` 不是 BCB `endToEndId`。

---

## 1. 身份（官方名称、ISPB、客群）

| 项目 | 值 | 来源 |
| --- | --- | --- |
| 品牌 | PagBank（原 PagSeguro） | <https://developer.pagbank.com.br/docs/apis-pagbank> |
| 法定名称（Pix 参与者） | `PAGSEGURO INTERNET IP S.A.` | 仓库 `server/data/participants.json`（`ispb=08561701`, `short_name=PagBank`） |
| 法定名称（Open Finance 目录） | `Pagseguro Internet Instituicao de Pagamento S.A.` | <https://api.directory.openbankingbrasil.org.br/participants>（`OrganisationName=PAGSEGURO`） |
| CNPJ | `08.561.701/0001-01` | PagBank Developers 页脚：`PAGSEGURO INTERNET PAYMENT INSTITUTION S/A - CNPJ/MF 08.561.701/0001-01`（<https://developer.pagbank.com.br/reference/criar-transferencia>） |
| ISPB | `08561701` | `participants.json`；Open Finance 目录 `RegistrationId=08561701`、`RegistrationNumber=08561701000101` |
| Open Finance 状态 | `Active`，`OrganisationId=21f306af-5a9a-5dc6-a8f3-f56ff394e7be` | <https://api.directory.openbankingbrasil.org.br/participants> |

**客群：个人（PF）与公司（PJ）都服务。** PagBank 的 Conta Digital 页面明确写“Conta para PF e PJ”，并列出 Pix、TED、Cartão 等个人产品：<https://pagbank.com.br/conta-digital/conta-digital-gratis>。PJ 产品页面向“empreendedor e dono de negócio”，提供 Conta PJ、Pix、boleto、folha、maquininha：<https://pagbank.com.br/conta-digital/conta-pj-gratis>。Open Finance 目录同时有 `customers-personal` 与 `customers-business` 两个 Active API family，且 `accounts` family 为 Active，说明两类客群都可作为数据持有方被授权共享：<https://api.directory.openbankingbrasil.org.br/participants>。Pluggy 的 Open Finance 覆盖表也把 PagBank 标为 `Pessoal, Empresarial`：<https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage>。

**不要混淆的实体：** `BancoSeguro S.A.` 是 PagBank 的信贷/CDB 合作银行（PagBank 页面注明“A concessão de crédito é de responsabilidade do BancoSeguro S.A.”），不是账户持有人开立支付账户的实体；`participants.json` 中也没有 BancoSeguro 的 Pix ISPB。账户与 Pix 关系应记在 `PAGSEGURO INTERNET IP S.A.` / ISPB `08561701` 名下：<https://pagbank.com.br/conta-digital/conta-digital-gratis>。

MEI：PagBank 的 PJ 账户与博客明确覆盖 MEI（例如“Qual o melhor banco para abrir conta MEI?”）：<https://blog.pagbank.com.br/melhor-banco-abrir-conta-mei>。MEI 属 PJ/company，不改变上表的 ISPB。

---

## 2. Banco Central API Pix（收款侧）

### 2.1 是否提供、给谁

**提供，但是“收款人/商户”产品，不是个人账户的公开 API。** 证据链：

1. PagBank 状态页有独立的 **API Pix** 组件，且拆分到 `Criação de cobrança`、`Recebimento de pagamentos`、`Devolução de recebimento`、`Envio de notificações`，当前均为 Operational：<https://status.pagbank.com.br/>。
2. PagBank 的公开 Postman collection（`PagSeguro APIs`）有完整 `PIX` 文件夹，描述为“API PIX ... padroniza serviços oferecidos por PSPs recebedores ... A API segue os padrões determinados pelo Banco Central do Brasil. Documentação oficial https://github.com/bacen/pix-api/releases/tag/2.1.0”：<https://documenter.getpostman.com/view/10863174/TVetc6HV>。
3. PagBank 的凭据申请表标题就是 **“PagBank - Habilitar API PIX — Solicitação de credenciais para habilitação de novos clientes à API PIX”**，机构署名 `PagBank Internet S.A`：<https://app.pipefy.com/public/form/z7Uas1lI>。
4. 官方文档在环境说明里把 **“APIs de Transferência e Pix Bacen”** 单列，使用 `secure.api.pagseguro.com` / `secure.sandbox.api.pagseguro.com`：<https://developer.pagbank.com.br/docs/ambientes-disponiveis>。

**给谁：** collection 的 PIX 文件夹从头到尾使用“PSP recebedor / usuário recebedor”，认证章节要求“informando o nome da sua empresa e o e-mail registrado na Pagseguro”，凭据表单也以公司名/`Nome Fantasia` 为输入；因此本文把 `who` 记为 **company**。MEI/CPF 卖家是否也能获批，公开文档没有写，列入 Unverified。

**当前文档缺口（重要）：** 新版开发者门户的 `reference/pix-authentication` 现在返回 404；`v1.0/reference/pix` 只有一个空标题；门户索引 `llms.txt`（<https://developer.pagbank.com.br/llms.txt>）不含 Pix Bacen 条目。可公开取得的完整参考是上面的 Postman collection（PagBank 员工在 2022 年论坛回复中给出的链接），以及状态页。按“页面 404 也是发现”的规则记录：<https://developer.pagbank.com.br/reference/pix-authentication>（404）、<https://developer.pagbank.com.br/v1.0/reference/pix>（仅标题）。

### 2.2 凭据怎么拿、mTLS 与 OAuth

collection 的 `Autenticação` 文件夹原文（清洗 HTML 后）：

> “Gerar um Client ID OAuth 2.0, Client Secret OAuth 2.0 e Certificado Digital mTLS. Para gerar suas credenciais, abra uma solicitação no Portal PagSeguro ... Link: https://app.pipefy.com/public/form/z7Uas1lI ... O SLA de resposta é de até 2 dias úteis.”
>
> “Para solicitar um access token e utilizar a API PIX será necessário informar um certificado digital válido e ativo no header de cada requisição ... CRT File = Arquivo .pem; KEY File = Arquivo .Key ... O certificado sempre será fornecido pelo Pagseguro, você irá recebê-lo junto com o seu CLIENT_ID e CLIENT_SECRET via pipefy.”

来源：<https://documenter.getpostman.com/view/10863174/TVetc6HV>（PIX → Autenticação）。

- **证书**：PagBank 自己签发并随 `client_id`/`client_secret` 一起通过 Pipefy 交付的 mTLS 客户端证书（`.pem` + `.key`）；不是客户自备的 ICP-Brasil/公共 CA 证书。有效期未在 PIX collection 写明（Connect 的证书文档说默认 2 年，但那是 `certificate.create` 流程，不能直接套到 PIX 证书）：<https://developer.pagbank.com.br/docs/certificado-digital>。
- **Token 端点**：collection 只给出 Sandbox 的 `POST https://secure.sandbox.api.pagseguro.com/pix/oauth2`；官方环境页规定生产基域是 `https://secure.api.pagseguro.com`，因此生产应为同路径（`/pix/oauth2`）。这是按官方 host 规则做的机械映射，未在生产调用验证。
- **HTTP Basic**：`username = Client_ID`，`password = Client_Secret`；body `{"grant_type":"client_credentials","scope":"pix.read pix.write cob.read"}`。
- **Token 有效期**：响应示例 `expires_in: 31536000`（1 年），不是 BCB 常见的短时 token；实现必须按 1 年缓存并在到期前轮换。
- **Scopes**（collection 的 Autenticação 表格）：`cob.write`（改/建即时 cobrança）、`cob.read`（查 cobrança）、`pix.write`（改 Pix）、`pix.read`（查 Pix）、`webhook.write`、`webhook.read`、`payloadlocation.write`、`payloadlocation.read`。token 响应示例里出现的是 `pix.read pix.write cob.read cob.write`，说明可按需组合。
- **环境**：生产 `https://secure.api.pagseguro.com`；Sandbox `https://secure.sandbox.api.pagseguro.com`（<https://developer.pagbank.com.br/docs/ambientes-disponiveis>）。collection 默认全部指向 sandbox。

### 2.3 端点清单（BCB 2.1.0 风格，但路径有前缀）

来自 collection 的 `PIX` 文件夹（<https://documenter.getpostman.com/view/10863174/TVetc6HV>）：

| 方法 | 路径（相对 `secure.api.pagseguro.com`） | 作用 | 关键请求/响应 |
| --- | --- | --- | --- |
| POST | `/pix/oauth2` | 取 token | Basic `client_id:client_secret`；`grant_type=client_credentials`；`scope=...` |
| PUT | `/instant-payments/cob/{txid}` | 创建即时 cobrança | body：`calendario.expiracao`、`devedor.cpf/cnpj/nome`、`valor.original`（字符串，点号小数）、`chave`、`solicitacaoPagador`、`infoAdicionais[]` |
| PATCH | `/instant-payments/cob/{txid}` | 修订/删除 cobrança | body 例：`{"status":"REMOVIDA_PELO_USUARIO_RECEBEDOR"}`；每次修订 `revisao+1` |
| GET | `/instant-payments/cob/{txid}?revisao=0` | 查单笔 cobrança | 响应含 `pix[]`；支付后该项含 `endToEndId`、`txid`、`valor`、`horario`、`pagador{cpf/cnpj/nome, infoPagador}`、`devolucoes[]` |
| GET | `/instant-payments/cob?inicio=&fim=&txid=&status=&cpf=&cnpj=` | 列 cobranças | 响应 `{parametros:{inicio,fim,paginacao{...}}, cobs:[...]}`；分页默认 100，最大 1000 |
| GET | `/instant-payments/pix/{e2eid}` | 按 E2E 查单笔收款 | 响应 `{endToEndId, txid, valor, horario}` |
| GET | `/instant-payments/pix?inicio=&fim=&txid=&cpf=&cnpj=` | 列已收 Pix | 响应 `{parametros:{...}, pix:[{endToEndId,txid,valor,horario,devolucoes?}]}`；分页默认 100，最大 1000 |
| PUT | `/instant-payments/pix/{e2eid}/devolucao/{id}` | 申请全额退款 | body `{"valor":"7.89"}`；响应 `{id,rtrId,valor,horario.solicitacao,status}` |
| GET | `/instant-payments/pix/{e2eid}/devolucao/{id}` | 查退款 | 同上 |
| PUT | `/instant-payments/webhook/{chave}` | 注册 webhook | body `{"webhookUrl":"https://..."}` |
| GET | `/instant-payments/webhook/{chave}` | 查 webhook | 响应 `{webhookUrl, chave, criacao}` |
| DELETE | `/instant-payments/webhook/{chave}` | 删除 webhook | 204 |
| GET | `https://{Location}` | 取 QR 的 JWS payload | `application/jose`；`Location` 由创建 cobrança 的响应给出 |
| POST | `https://sandbox.api.pagseguro.com/pix/pay/{txid}` | Sandbox 模拟付款 | body `{"status":"PAID","tx_id":""}`；用的是 Sandbox 门户里的另一个 token，不是 client_credentials token |

注意：这是 BCB 2.1.0 的“形状”，但路径不是 BCB 根路径。PagBank 在 `/cob`、`/pix`、`/webhook` 前统一加了 `/instant-payments`，OAuth 也不是 BCB 的 `/oauth/token` 而是 `/pix/oauth2`。任何按 BCB 根路径硬编码的客户端都要改 base path。

### 2.4 Webhook：注册、认证、重试、回调体

**注册**：`PUT /instant-payments/webhook/{chave}`，body `{"webhookUrl":"https://pix.example.com/api/webhook/"}`；`{chave}` 是 Pix 地址键（collection 的例子是 UUID 形式的随机键）。每个 chave 一个 webhook；`GET` 返回 `webhookUrl`/`chave`/`criacao`，`DELETE` 删除。论坛里 PagBank 员工也确认了同一个 `PUT https://secure.sandbox.api.pagseguro.com/instant-payments/webhook/{{chave}}` 与 `{"webhookUrl": ...}`：<https://developer.pagbank.com.br/discuss/6740ff06eba283006b2b02a7>。

**认证：mTLS，没有共享 header token/HMAC/IP allowlist 的文档。** collection 的 `Objeto Notificações` 原文：

> “as notificações oriundas do PSP recebedor ao usuário recebedor trafegarão utilizando um canal **mTLS**. Portanto, seguindo a recomendação do BACEN, ao enviarmos a notificação de callback **nós assinaremos a requisição com as chaves pública e privada do mesmo certificado que disponibilizamos para autenticação mútua no consumo da API Pix**. Cabe à aplicação que recebe o callback validar se o certificado assinado é o mesmo disponibizado por nós para o consumo da API Pix, para garantir que a origem da requisição é segura e aceitá-la.”

并且 `Exemplo de Callback` 给的 curl 是：

```bash
curl --location --request POST 'https://pix.example.com/api/webhook/' \
  --cert cert.pem --key cert.key
```

也就是 **PagBank 作为 TLS 客户端，用发给你的同一张证书向你发起 POST**；你的接收端必须在 TLS 层要求并校验这张客户端证书。没有 `x-signature`、没有 `Authorization`、没有 IP allowlist 的公开说明。来源：<https://documenter.getpostman.com/view/10863174/TVetc6HV>（PIX → Gerenciamento de notificações）。

**重试行为：未公开。** collection、官方文档、论坛回复都没有写重试次数/间隔/超时。列入 Unverified。

**回调体：不是 `{"pix":[...]}`，而是裸 JSON 数组。** collection 的 `Exemplo de Callback` 原文（`originalRequest.body.raw`）：

```json
[
    {
        "devolucoes": [],
        "endToEndId": "E08561701202012281237WMNRYKHXAYB",
        "horario": "2020-12-28T09:37:59.899261",
        "txId": "123456789012345678901234567890003",
        "valor": "1200"
    }
]
```

带退款时：

```json
[
    {
        "endToEndId": "E08561701202012292039PFG3LWGYZVV",
        "txId": "8888888888888888888888888888001",
        "valor": "1500",
        "horario": "2020-12-29T17:41:28.64576",
        "devolucoes": [
            {
                "id": "callegas3",
                "rtrId": "D08561701202012292045NU8LEVOJUOZ",
                "valor": "1500",
                "horario": {
                    "solicitacao": "2020-12-29T17:45:51.447099",
                    "liquidacao": "2020-12-29T17:45:59.231952"
                },
                "status": "DEVOLVIDO"
            }
        ]
    }
]
```

同一 collection 的 `Consultar lista de pix recebidos` 用 `valor: "1.02"`（点号小数），论坛员工回复的例子用 `"1.10"`，而上面的回调例子用 `"1200"`/`"1500"`。**`valor` 的标度在公开材料中不一致**（十进制字符串 vs 看起来像“分”的整数字符串），不能假设固定标度。来源：<https://documenter.getpostman.com/view/10863174/TVetc6HV>；论坛：<https://developer.pagbank.com.br/discuss/62968c567304160029046d63>。

**与标准回调体的偏差清单**（标准体：`{"pix":[{endToEndId, valor, horario, txid?, chave?, infoPagador?, devolucoes?}]}`）：

| # | 偏差 | 证据 |
| --- | --- | --- |
| 1 | 根是 **数组** `[...]`，不是 `{"pix":[...]}` 对象 | collection `Exemplo de Callback`；论坛员工回复 |
| 2 | 字段名是 **`txId`**（大写 I），不是 `txid` | 同上 |
| 3 | `valor` 是字符串，示例同时出现 `"1.10"` 与 `"1200"`/`"1500"`；无固定标度说明 | collection + 论坛 |
| 4 | `horario` 示例 **没有时区偏移**（`2020-12-28T09:37:59.899261`），不是 RFC3339 带 `-03:00` | collection |
| 5 | 回调示例里 **没有 `chave`、没有 `infoPagador`** | collection |
| 6 | 路径前缀 `/instant-payments`，OAuth 是 `/pix/oauth2`，不是 BCB 根路径 | collection 端点表 |
| 7 | 收款列表响应包在 `{parametros, pix}` 中；分页字段是 `paginacao.paginaAtual` / `paginacao.itensPorPagina` | collection `Objeto Recebimento` |

`endToEndId` 本身是标准命名；`devolucoes[]` 的结构也与 BCB 接近，但 `valor` 同样是无标度字符串。

### 2.5 收款列表、查询与对账

- **按 E2E 查单笔**：`GET /instant-payments/pix/{e2eid}` → `{endToEndId, txid, valor, horario}`（collection `Consultar Pix`）。
- **列表**：`GET /instant-payments/pix?inicio=&fim=&txid=&cpf=&cnpj=&paginacao.paginaAtual=&paginacao.itensPorPagina=`。`inicio`/`fim` 是必填 RFC3339；`paginacao.itensPorPagina` 默认 100、范围 1..1000；响应 `{"parametros":{...},"pix":[...]}`（collection `Consultar lista de pix recebidos`、`Objeto Recebimento`）。

  ⚠️ collection 的列表响应示例把 `endToEndId` 写成 32 位十六进制（`727f79e2dfbe410ab4356be6a49b3e53`），不以 `E` 开头；而 `GET /pix/{e2eid}` 的示例是标准 `E08561701202011202103DLBG8NQRK2H`。这可能是旧示例/脱敏，不能据此认为列表返回的是内部 id；接入时必须在 Sandbox 用真实回调/收款核对列表里的 `endToEndId`，并按 CONTRACT 的 `^[ED][0-9A-Z]{8}[0-9]{12}[A-Za-z0-9]{11}$` 做校验。
- **最大窗口/保留期：PagBank 没有公开。** collection 只要求 `inicio`/`fim`，没有写最大跨度，也没有写历史保留期；因此本报告不猜 24h/7d/30d，列入 Unverified。
- **最佳对账路径**：如果你知道 `txid`，`GET /instant-payments/cob/{txid}?revisao=0` 返回的 **cobrança 对象**中的 `pix[]` 是公开 schema 中同时带 **`endToEndId`** 与 **`pagador{cpf/cnpj/nome, infoPagador}`** 的收款对象（创建/修订/查询 cobrança 都返回同一对象；`GET /cob` 是稳定取得它的路径）。`GET /pix/{e2eid}` 和 `GET /pix` 列表都不带 pagador（`Objeto Recebimento` 里 `pagador` 的 `RESPONSE:Não`）。这就是 DREX 应优先使用的“按 cobrança 拉收款”路径。
- **Sandbox**：有，`secure.sandbox.api.pagseguro.com`；`POST https://sandbox.api.pagseguro.com/pix/pay/{txid}` 可以模拟付款（需要 Sandbox 门户的另一个 token，不是 client_credentials token）。collection 的 `Simular Pagamento de Cobrança em Sandbox` 描述与 body 给出以上细节。

### 2.6 与仓库既有研究的差异

- `docs/research/bank-apis-digital.md` 把 PagBank 的 Pix 归为 “❌ Proprietary Orders API”，即没有把 BCB 标准 API Pix 计入。**这一条需要修正**：PagBank 确实有 BCB 2.1.0 风格的 API Pix（`/instant-payments/...`），只是文档不在新版门户索引里，且只面向收款商户；Orders API 的 Pix 是另一条产品线。
- 同文 §4 第 5 条“PagBank EDI movement fields ... not the JSON schema”已由 EDI 手册补全（见 §4）；第 6 条“Connect scopes 是否能读 statement”已确认：Connect scopes 只有 `payments.*`、`accounts.read`、`checkout.*`，没有 statement scope（见 §7/§2.1）。

---

## 3. 账户持有人发出的 Pix（sent Pix）

### 3.1 API 与端点

PagBank 有一条独立的 **API de Transferências**，可以做 P2P（PagBank 内）与 PIX（外部）转账。来源：<https://developer.pagbank.com.br/docs/transferencias>、<https://developer.pagbank.com.br/reference/introducao-api-transferencias>。

| 项目 | 值 | 来源 |
| --- | --- | --- |
| Token 端点 | 文档明确 Sandbox：`POST https://secure.sandbox.api.pagseguro.com/oauth2/token`；生产按官方 host 规则为 `https://secure.api.pagseguro.com/oauth2/token`（文档未直接给出生产 URL） | <https://developer.pagbank.com.br/reference/obter-access-token-para-transferencia>、<https://developer.pagbank.com.br/docs/ambientes-disponiveis> |
| 认证 | HTTP Basic `client_id:client_secret` + mTLS 证书 `.key`/`.pem`；`grant_type=client_credentials` | 同上；<https://developer.pagbank.com.br/reference/introducao-api-transferencias> |
| Scopes | `transfer.create`、`transfer.read` | 同上 |
| Token 有效期 | 响应示例 `expires_in: 31536000`（1 年） | <https://developer.pagbank.com.br/reference/obter-access-token-para-transferencia> |
| 创建 | `POST https://secure.api.pagseguro.com/transfers` | <https://developer.pagbank.com.br/reference/criar-transferencia> |
| 查单笔 | `GET https://secure.api.pagseguro.com/transfers/{id}` | <https://developer.pagbank.com.br/reference/consultar-transferencia-pelo-id> |
| 列表 | `GET https://secure.api.pagseguro.com/transfers?reference_id=&start_date=&end_date=` | <https://developer.pagbank.com.br/reference/consultar-transferencia-pelo-id-do-cliente-ou-periodo> |

**创建请求**（`Objeto Transferência`，<https://developer.pagbank.com.br/reference/objeto-transferencia>）：

- `amount.value`（字符串；`Objeto Transferência` 明确说“valor a ser cobrado em centavos”，并给 `R$ 1.500,99 = 150099` 的例子；但查询响应示例出现 `"099"`，示例本身不一致，见 Unverified）、`amount.currency="BRL"`。
- `description`（1..72 字母数字）、`reference_id`（≤64 字母数字）。
- `instrument.type`：`P2P` 或 `PIX`。
  - `PIX` 时必填 `instrument.pix.key` 和 `instrument.pix.tax_id`；或走银行数据：`bank_ispb`、`bank_branch`、`account_number`、`account_type`（`CC`/`PP`/`PG`/`CS`）。
  - `P2P` 时必填 `instrument.p2p.branch` + `account_number`，或 `account_id`/`email`。
- `notification_urls`：一个 URL（文档说“por ora, somente aceitamos uma url”）。
- `x-idempotency-key` header 可选。

**响应/状态**：`id`（`TRAN_...`）、`created_at`、`status`（`CREATED` → `PROCESSING` → `SUCCESS`/`FAILED`）、`amount`、`description`、`reference_id`、`instrument`、`notification_urls`、`links`。来源：<https://developer.pagbank.com.br/reference/consultar-transferencia-pelo-id>。

**是否带 endToEndId：没有。** `Objeto Transferência` 与查询响应 schema 都没有 `endToEndId`/`e2eId` 字段；只有 `id`（PagBank 的 `TRAN_...`）、`reference_id`、金额、状态、instrument。通知回调的 payload 也没有公开 schema。所以 DREX 不能把“通过 PagBank 发出的 Pix”按 E2E 入库；只能用 `reference_id`/`TRAN_id` + 金额 + 时间做弱匹配。

**历史列表**：`GET /transfers?start_date=&end_date=&reference_id=`，文档明确“Transferências dos últimos 4 meses podem ser recuperadas. Para maiores períodos entre em contato com o suporte do PagBank.”；按最旧到最新排序，支持分页。来源：<https://developer.pagbank.com.br/reference/consultar-transferencia-pelo-id-do-cliente-ou-periodo>。这是“API 创建的转账”的列表；能否列出 App/网银里手工发起的全部 Pix，文档没有承诺，列入 Unverified。

**谁可以用**：文档面向“vendedor/客户”，且创建 API 需要“entrar em contato com o seu executivo comercial”才能开通；因此 `who` 记为 company（MEI/PF 卖家是否可开通未确认）。来源：<https://developer.pagbank.com.br/docs/transferencias>（“Liberação da API”）。

**结论**：PagBank 有“发送 Pix”的 API 与状态查询/列表，但 **不带 E2E**，也不能证明能列全部历史手工 Pix。对 DREX 来说，它适合“由 DREX 发起并跟踪的转账”，不适合“抓取账户持有人所有已发 Pix”。

---

## 4. 对账单（extrato）API

### 4.1 EDI movement API（商户/收单侧）

PagBank 的公开 statement API 是 **EDI**，不是 conta digital 的 extrato。官方文档：

- `GET https://edi.api.pagbank.com.br/movement/{ediVersion}/{tipoMovimento}/{AAAA-MM-DD}?pageNumber={pageNumber}&pageSize={pageSize}`
- `ediVersion=v3.00`；`tipoMovimento` ∈ `transactional`、`financial`、`cashouts`、`balances`。
- 一次只能查 **一个日期**，不能查区间；默认/最大 1000 条/页；D+1 才完整；响应 header `VALIDADO: TRUE/FALSE` 表示该日期是否已处理完。
- 认证是 **USER（estabelecimento 号）+ TOKEN（EDI token）**，不是账户 token；EDI token 要通过 Pipefy 申请（“Novas Ativações - EDI” → “Geração de token API EDI”），可 1xN 或 1x1；**EDI 没有 Sandbox**，所有请求返回真实数据。

来源：<https://developer.pagbank.com.br/docs/api-do-extrato-edi>、<https://developer.pagbank.com.br/docs/edi>。

**EDI 的定位**：它是“vendedor”的收单/结算流水，不是 PagBank 数字账户的银行流水。EDI 手册明确写“Todo cliente da adquirente PagBank possui uma conta de saldo disponível interna para liquidação (não é a conta corrente digital do PagBank)”：<https://drive.google.com/file/d/1Hs5YwxM2Jy3MD2U_QsBqOaCnWzFa_5jC/view>（EDI 手册，第 35 页附近）。因此个人账户里的普通 Pix 转账 **不保证**出现在 EDI。

### 4.2 EDI 里 Pix 行的字段

`transactional` 的 Pix 销售样本（`docs/cenarios-de-teste` 的 Cenário 4 与 EDI 手册）：

| 字段 | 示例/值 | 含义 |
| --- | --- | --- |
| `meio_pagamento` | `"11"` | 11 = Pix（手册“Meio de pagamento = 11 (Pix)”） |
| `instituicao_financeira` | `"BACEN"` | Pix 销售固定为 BACEN |
| `tipo_evento` | `"1"` | 1 = Venda ou pagamento |
| `tipo_transacao` | `"1"` | 1 = Pagamento |
| `tx_id` | `"20251209000248952120484476922490"` | 手册：“Código único para identificação de transações PIX”；**不是** `endToEndId`（示例是 32 位纯数字，不以 `E` 开头） |
| `codigo_ur` | `"DD9DF90D..."` | 应收单元（UR）代码 |
| `arranjo_ur` | `"PIX"` | 应收安排 |
| `valor_total_transacao` / `valor_parcela` / `valor_liquido_transacao` | 数字 | 交易/应收/净额 |
| `status_pagamento` | `"1"` / `"3"` | 交易/结算状态 |
| `codigo_transacao` | 32 hex | PagBank 交易码，不是 E2E |
| `data_inicial_transacao` / `hora_inicial_transacao` | `2024-07-30` / `14:35:04` | 交易时间 |
| `data_prevista_pagamento` | 日期 | 预计结算 |
| `canal_entrada` / `meio_captura` / `leitor` | `ME` / `5` / `12` | 渠道/捕获方式/设备 |

`financial` 的 Pix 行重复 `tx_id`、`meio_pagamento=11`、`instituicao_financeira=BACEN`，并加 `data_movimentacao`、`valor_liquido_transacao`、`taxa_antecipacao` 等；`cashouts` 只有 `tipo_cashout`/`valor_cashout`/银行数据，不含付款人姓名/文档。

**关键结论：**

- **`carries_e2e = no`**：EDI 手册与样本都没有 `endToEndId`；只有 `TX_ID`（“Código único para identificação de transações PIX”）。`TX_ID` 是否在生产中恰好等于 E2E 未证明；示例格式（32 位数字）与 BCB E2E（`E` + ISPB + 日期时间 + 随机段）不符，不能当 E2E 用。来源：EDI 手册 + <https://developer.pagbank.com.br/docs/cenarios-de-teste>。
- **`carries_counterparty = no`**：Pix 销售行没有付款人 `nome`/`CPF`/`CNPJ`；只有 `estabelecimento`（收款商户）和 `instituicao_financeira=BACEN`。手册的“Informações adicionais → PIX”也只说用 `meio_pagamento=11`、`instituicao_financeira=BACEN` 识别，没有给 counterparty 字段。
- **历史深度**：一次一天、D+1；没有公布保留期。EDI 的 `pageNumber`/`pageSize` 只控制分页。

### 4.3 个人账户的 statement API

没有找到 PagBank 面向个人 conta digital 的公开 JSON statement API。门户只有：

- `GET /accounts/{account_id}`（Connect，查账户信息，不是流水）：<https://developer.pagbank.com.br/reference/consultar-conta>；
- EDI（商户/收单，见上）；
- Open Finance Accounts API（见 §6，需用户 consent，标准 schema，不带 E2E）。

PagBank 帮助中心只描述 App/网银的“Extrato da conta”与导出 PDF/CSV：<https://blog.pagbank.com.br/extrato-pagbank>、<https://faq.pagbank.com.br/duvida/como-consultar-o-compartilhar-o-comprovante-de-uma-transacao/926>。因此个人的“可编程流水”只能走 Open Finance 或收据；没有直接 API。

---

## 5. 收据（comprovante）

### 5.1 仓库已有条目与本次验证

`docs/research/receipt-layouts.md` §2.11 已记录：

- 识别词：`PagBank`、`PagSeguro Internet Instituição de Pagamento S.A.`、`Comprovante de envio de Pix`、`Código da transação Pagbank`、`Código da transação Pix`。
- E2E 标签：`Código da transação Pix`。
- 陷阱：`Código da transação Pagbank` 是 UUID，不是 E2E。
- 日期 `03/06/2025 às 18:00:24`；金额 `Valor da transferência`；`De`/`Para` 双方块；掩码 `*** 000.000-**`。
- 来源等级：OCR（数据集 `comprovante_021.jpg`）。

本次用三份公开样本复核并扩展：

| 样本 | 日期 | 观察 |
| --- | --- | --- |
| Scribd `Comprovante de Transferência Pix PagBank` | 2025-03-10 | 文本提取显示 `Código de transação Pix`（**“de”，不是“da”**）与 `Código de transação Pagbank`（UUID）；同一版式；`Valor da transferência`；`De`/`Para`；来源：third-party upload (URL withheld) |
| CulturAZ Santo André `comprovantes-fevereiro.pdf` | 2025-02-06 | PDF 有 4 页，`pdftotext` 输出 4 字节（**无文本层**），是图片型 PDF；来源：third-party upload (URL withheld) |
| Prefeitura de Turmalina 拍卖附件 | 2026-01-20 | 第 2 页 OCR 得到 `Comprovante de envio de Pix`、`20/01/2026 às 15:05:40`、`Valor da transferência`、`Tipo de transferência`、`Código da transação Pagbank` + UUID、`Código da transação Pix` + `E08561701202601201804xxxxxxxxxxxx`、`De`/`Para`；PDF 本身无文本层，是扫描/图片；来源：third-party upload (URL withheld) |

**扩展结论：**

- E2E 标签有 **`Código da transação Pix`** 与 **`Código de transação Pix`** 两种（da/de）；解析器必须两者都接受。2026 年样本仍是“da”，所以不是简单的年份切换。
- 陷阱标签也有 **`Código da transação Pagbank`** 与 **`Código de transação Pagbank`** 两种；值都是 UUID（`xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx`），绝不能当 E2E。
- 版式稳定：标题 `Comprovante de envio de Pix`（偶尔 `Comprovante de envio de Pix` 下无“Pix”标题差异）；日期 `DD/MM/YYYY às HH:MM:SS`；金额 `Valor da transferência` + `R$ 1.234,56`；`Tipo de transferência` + `Pix`；随后是 PagBank UUID、Pix E2E；`De`（Nome/CPF/Instituição）与 `Para`（Nome/CPF 或 CNPJ/Instituição/Chave）。顺序是 De 先、Para 后。
- 文档掩码：`***.000.000-**`、`*** 000.000-**`、`***.000.000-**`、`**000.000/0001-**`；星号与数字之间可能有空格，OCR 也可能缺点。解析器只做展示，不要把掩码规范化后写回（CONTRACT 要求 counterparty document “stored exactly as received”）。
- **载体**：App 的“Ver comprovante → Compartilhar”与网页的“Salvar comprovante”是主要路径（<https://faq.pagbank.com.br/duvida/como-ver-o-comprovante-de-um-pix/1084>、<https://faq.pagbank.com.br/duvida/como-consultar-o-compartilhar-o-comprovante-de-uma-transacao/926>）。本次取得的两份公开 PDF 样本都是 **图片型 PDF（无文本层）**；App 分享也常见 JPG/PNG 截图。`receipt-layouts.md` 把 PagBank 标为“仅截图 OCR”，本次扩展为“截图或图片型 PDF，均无文本层”。
- **是否邮件发送收据**：没有找到 PagBank 官方“Pix 收据自动发邮件”的说明。帮助中心只说可以把 **extrato** 导出并发送到注册邮箱（<https://blog.pagbank.com.br/extrato-pagbank>），以及收据可在 App 保存/分享。Reclame Aqui 上有一条客户转述 PagBank 回复“não será enviado os comprovantes referente a recebimento e pagamento via Pix”（<https://www.reclameaqui.com.br/pagseguro/fim-o-envio-de-email-com-transacoes-em-pix_2y8qz8TKLAdjltke/>；本网络访问该页返回 403，仅作线索），但这是客户投诉、不是官方文档。因此 `emails_receipt` 记为 **unknown**。
- **是否有公开样本**：有。上述 CulturAZ/Turmalina/Scribd 都是公开可访问的真实收据版式；仓库数据集 `comprovante_021.jpg` 也是公开样本。`sample_published = yes`。

### 5.2 对解析器的具体要求

- 标签正则：`C[óo]digo\s+d[ae]\s+transa[çc][ãa]o\s+Pix`（da/de 都接受）。
- 排除：`C[óo]digo\s+d[ae]\s+transa[çc][ãa]o\s+Pagbank`（大小写不敏感），其值是 UUID；不要用“取下一个 32 字符 E 开头行”的偷懒规则，因为 UUID 也可能紧邻。
- E2E 校验：32 字符、以 `E`（收款/付款）或 `D`（退款）开头；PagBank 的 E2E 前 8 位是 `08561701`（ISPB），可作为 warning，不能作为账户识别依据（E2E 前缀是付款方 PSP 的 ISPB）。
- 日期：`DD/MM/YYYY às HH:MM:SS`；`às` 带重音，OCR 可能变成 `as`。
- 金额：`Valor da transferência` 下一行 `R$ 1.234,56`；不要误取 `Valor da transferência` 之外的费用行。
- 方向：比较 owner 的 `document`/`name` 与 `De`/`Para`；不要用标题判断（收据标题在转入/转出都可能出现）。
- 图片：服务端不做 OCR；客户端需先把截图/图片型 PDF OCR 成 `text/plain` 再推送，或在 App 端直接分享文本。与 `docs/CONTRACT.md` 的“scanned images are not OCR'd”一致。

---

## 6. Open Finance

### 6.1 是不是数据持有方/传输方

**是。** Open Finance 巴西官方目录中 `PAGSEGURO` 为 `Active`，`RegistrationId=08561701`，其 `AuthorisationServers[].ApiResources` 明确包含：

- `accounts` 2.5.1（Active）
- `credit-cards-accounts` 2.4.0
- `customers-personal` 2.3.0
- `customers-business` 2.3.0
- `payments-consents` 5.0.0、`payments-pix` 5.0.0、`payments-pix-recurring-payments` 2.2.1、`payments-pix-recurring-payments-automatic` 2.2.1
- 以及 investments/loans/opendata 等 family

来源：<https://api.directory.openbankingbrasil.org.br/participants>（检索 `OrganisationName=PAGSEGURO`）。

PagBank 的 accounts API 端点（目录里的 `ApiDiscoveryEndpoints`）：

- `https://openbanking.api.pagseguro.com/open-banking/accounts/v2/accounts`
- `.../accounts/{accountId}`
- `.../accounts/{accountId}/balances`
- `.../accounts/{accountId}/transactions`
- `.../accounts/{accountId}/transactions-current`
- `.../accounts/{accountId}/overdraft-limits`

所以 PagBank 既是 **数据传输方（accounts/customers/credit-cards）**，也是 **支付发起方（payments-pix）**。对 DREX 的“读流水”需求，accounts 相关 family 足够；payments 与 DREX 无关。

### 6.2 Open Finance Accounts 的字段与 E2E 限制

PagBank 在目录中声明的 accounts family 是 2.5.1；本文能公开取得并核对的是仓库 main 分支的 2.5.0-beta.2 OpenAPI（未取得 2.5.1 文件，字段名以该版本为准，可能与 2.5.1 有增补）。该版本 `AccountTransactionsData` 的字段包括：

`transactionId`、`completedAuthorisedPaymentType`、`creditDebitType`、`transactionName`、`type`、`typeAdditionalInfo`、`transactionAmount`、`transactionDateTime`、`partieCnpjCpf`、`partiePersonType`、`partieCompeCode`、`partieBranchCode`、`partieNumber`、`partieCheckDigit`。

来源：<https://github.com/OpenBanking-Brasil/openapi/blob/main/swagger-apis/accounts/2.5.0-beta.2.yml>（本地 raw：<https://raw.githubusercontent.com/OpenBanking-Brasil/openapi/main/swagger-apis/accounts/2.5.0-beta.2.yml>）。

**没有 `endToEndId` 字段。** `transactionId` 的定义是“Código ou identificador único prestado pela instituição que mantém a conta para representar a transação individual”，并明确要求尽量不可变；它不是 BCB E2E。`partieCnpjCpf` 是交易对手的 CPF/CNPJ（IN BCB 371 后对支付交易强制）；`codeISPB` 是交易对手机构的 ISPB（CREDITO 时是来源机构，DEBITO 时是目标机构，存在对手方信息时必填）；`partieCompeCode` 是 COMPE 代码（CONTRACT 明确要求用 `codeISPB` 而不是 `partieCompeCode` 填 `counterparty.ispb`）；`partieBranchCode`/`partieNumber`/`partieCheckDigit` 是对手方分行/账号。**这个 schema 版本没有 `partieName`**，所以 Open Finance 给不了对手方姓名，只给文档与银行数据。

对 DREX：Open Finance 可以补“账户流水/余额”，但不能保证补 E2E；如果用 `transactionId` 当 E2E 会污染主键。正确做法是把 `transactionId` 存为 `source_ref`，E2E 只从收据/API Pix/其它带 E2E 的源写入。

### 6.3 聚合器覆盖（有开发者 API 的）

| 聚合器 | 是否列出 PagBank | 证据 |
| --- | --- | --- |
| **Pluggy** | 是；`PagBank`，`Pessoal, Empresarial`，Accounts/Transactions/Credit Cards/Investments/Inv. Transactions 全绿 | <https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage> |
| **Klavi** | 是；`PagBank`，`BOTH`（PF+PJ），Institution Code `336` | <https://docs.klavi.ai/connect/participant-institutions> |
| **Openi** | 是；PagBank 页面明确“Contas PJ / Contas PF”，提供 saldo、extrato e lançamentos | <https://openi.com.br/integracoes/pagbank> |
| Belvo | 未确认（公开站点/文档未找到 PagBank 明确条目；`developers.belvo.com` 的 institutions 路径 404） | 列入 Unverified |
| Celcoin | 未确认（其 Open Finance 文档讲“Marcas no Diretório”与通用 API，没有公开 PagBank 支持列表） | 列入 Unverified |

Pluggy 的 `/connectors?isOpenFinance=true` 需要 API key，公开网页的覆盖表已足够作为“列出支持”的证据。Klavi 的页面是 Connect 的 participant institutions 表；行内容为 `PagBank | BOTH | 336`。Openi 的页面还写“142 instituições disponíveis”，并明确 PagBank 的 PF/PJ 都可连。

---

## 7. 成本与摩擦

| 项目 | 公开信息 | 来源 |
| --- | --- | --- |
| API 调用费 | 没有公布按调用计费；商户侧走 MDR/套餐 | <https://developer.pagbank.com.br/docs/apis-pagbank>、<https://pagbank.com.br/conta-digital/conta-digital-gratis> |
| 账户费 | Conta Digital 免费；若 360 天无交易，收 R$ 75/月（限额为账户余额） | <https://pagbank.com.br/conta-digital/conta-digital-gratis> |
| Pix 手续费（个人） | “Pix grátis e ilimitados” | 同上 |
| 商户 MDR | 按 maquininha/plano；公开页面不列统一 Pix API 费率 | <https://pagbank.com.br/conta-digital/conta-pj-gratis> |
| 最低合同/量 | 没有公布最低合同期或最低调用量；Transfers API 需商业执行经理开通，Pix API 需 Pipefy 审批，EDI 需商户账号 | <https://developer.pagbank.com.br/docs/transferencias>、<https://app.pipefy.com/public/form/z7Uas1lI>、<https://developer.pagbank.com.br/docs/edi> |
| 生产凭据 | 必须先 Sandbox + homologação；新账号默认 Sandbox，不能直接开生产 | <https://developer.pagbank.com.br/docs/crie-sua-conta-pagbank> |
| homologação | 强制；SLA 最多 4 个工作日（日志正确时）；电商平台/模块例外 | <https://developer.pagbank.com.br/docs/solicitar-homologacao> |
| Pix API 凭据 | 通过 Pipefy 申请，SLA 最多 2 个工作日；`client_id`/`client_secret` + mTLS 证书随凭据一起交付 | <https://documenter.getpostman.com/view/10863174/TVetc6HV>（Autenticação）、<https://app.pipefy.com/public/form/z7Uas1lI> |
| Pix API token | 1 年有效；到期需重新取 | collection 响应示例 `expires_in: 31536000` |
| mTLS 证书 | PagBank 签发；collection 说随凭据交付；Connect 文档说默认 2 年、换新会使旧证书立即失效（PIX 证书是否同一策略未写明） | <https://developer.pagbank.com.br/docs/certificado-digital> |
| Transfers API | 需要联系商业执行经理开通；PIX 转账还有每分钟请求数限制（需向商业确认） | <https://developer.pagbank.com.br/docs/transferencias> |
| EDI | 需要“conta de vendedor” + Pipefy 申请 EDI token；**没有 Sandbox**；D+1、一次一天 | <https://developer.pagbank.com.br/docs/edi>、<https://developer.pagbank.com.br/docs/api-do-extrato-edi> |
| Connect scopes | `payments.read`、`payments.create`、`payments.refund`、`accounts.read`、`payments.split.read`、`checkout.create`、`checkout.view`、`checkout.update`；**没有 statement/transaction scope** | <https://developer.pagbank.com.br/reference/solicitar-autorizacao-via-connect-authorization> |

**摩擦排序（对 DREX）：**

1. 个人账户：没有直接 API；只能收据 + Open Finance。收据是图片型，需客户端 OCR。
2. 公司账户：Pix API 要 Pipefy 审批 + mTLS 证书 +  homologação；EDI 要商户账号 + 另一个 token + 无 Sandbox；Transfers 要商业开通。
3. 文档可发现性差：Pix API 的正式参考页 404，只有 Postman collection/状态页/论坛；这会让接入方的 RFP/尽调成本变高。

---

## 8. DREX 需要做什么

### 8.1 今天可用的最佳路径

**个人账户（PF）：**

- **没有** PagBank 的公开 statement/sent-Pix API 可用。
- 最佳路径：**收据导入**（App/网页的 `Comprovante de envio de Pix`，客户端 OCR 成文本后 `POST /v1/ingest/receipt`）+ **Open Finance**（Pluggy/Klavi/Openi 任一，用户 consent 后读 accounts/transactions-current；没有 E2E，只能按金额/时间/对手方文档弱匹配）。
- 如果用户愿意把 PagBank 作为收款商户（PJ/MEI），才走 API Pix；纯个人账户不适用。

**公司账户（PJ/MEI）：**

- 收款：**API Pix**（BCB 2.1.0 风格）——`PUT /instant-payments/cob/{txid}` 建收款，`PUT /instant-payments/webhook/{chave}` 注册回调，`GET /instant-payments/pix?inicio=&fim=` 回溯，`GET /instant-payments/cob/{txid}` 的 `pix[]` 拿 E2E + pagador。
- 对账/结算：**EDI**（D+1，`transactional`/`financial`，`tx_id` + `meio_pagamento=11`；无 E2E、无 counterparty）。
- 数字账户流水：**Open Finance accounts**（若用户授权；`transactionId` 不是 E2E）。
- 主动发 Pix：**Transfers API**（可选；无 E2E，只有 `TRAN_...`/`reference_id`；4 个月列表）。

### 8.2 具体工作项

1. **新增 `pagbank_pix` connector（收款侧）**：OAuth2 `client_credentials` + mTLS（PagBank 签发的 `.pem`/`.key`），token 端点 `/pix/oauth2`，缓存 1 年；scopes 至少 `pix.read`、`cob.read`、`webhook.read`/`webhook.write`（按需）。
2. **Webhook receiver**：按 chave 注册 `PUT /instant-payments/webhook/{chave}`；TLS 层要求并校验 PagBank 客户端证书（同一张发给你的证书）；解析**裸数组**，并先归一化成 CONTRACT 的 `{"pix":[...]}` 信封（或新增 PagBank 专用 ingest 变体，因为现有 `POST /v1/hooks/{ingest_token}/pix` 只接受对象信封，裸数组会被 400）；映射 `endToEndId → e2e_id`、`txId → txid`、`valor`（字符串，先按十进制解析；若整数且无小数点，记录原值并走“疑似分”分支，不能静默乘 100）、`horario`（无时区，按 `America/Sao_Paulo` 解释并记录原串）、`devolucoes[]`。
3. **Puller（回溯/补偿）**：`GET /instant-payments/pix?inicio=&fim=&paginacao.paginaAtual=&paginacao.itensPorPagina=1000`，按 `endToEndId` 去重；窗口上限未知，先按 1 天/页、遇到 400 再缩窗；记录每次请求的 `parametros`。
4. **按 cobrança 拉收款（拿对手方）**：`GET /instant-payments/cob/{txid}?revisao=0`，读 `pix[]`；映射 `endToEndId`、`txid`、`valor`、`horario`、`pagador.cpf/cnpj/nome`、`pagador.infoPagador`、`devolucoes[]`。cobrança 对象是公开 schema 中同时给 E2E 与付款人信息的收款对象。
5. **EDI puller（商户结算）**：`GET https://edi.api.pagbank.com.br/movement/v3.00/{transactional|financial}/{YYYY-MM-DD}?pageNumber=&pageSize=1000`，USER=estabelecimento、TOKEN=EDI token；先读 `VALIDADO` header，`FALSE` 不落库；映射 `tx_id` 到 `source_ref`（**绝不写 `e2e_id`**；在证明它就是 Pix `txid` 之前也不要写 `txid`）、`meio_pagamento=11`、`arranjo_ur=PIX`、`valor_liquido_transacao`、`data_movimentacao`；无 counterparty。
6. **Transfers connector（可选，发出 Pix）**：`POST /transfers`，`instrument.type=PIX` + `pix.key`/`tax_id`，`notification_urls`；`GET /transfers/{id}` 轮询状态；`GET /transfers?start_date&end_date` 回溯 4 个月；把 `TRAN_id`/`reference_id` 存为 `source_ref`，不要伪造 E2E。
7. **收据解析器扩展**：接受 `Código da transação Pix` 与 `Código de transação Pix`；排除 `Código da transação Pagbank`/`Código de transação Pagbank` 的 UUID；支持 `DD/MM/YYYY às HH:MM:SS`、`Valor da transferência`、`De`/`Para`；图片型 PDF/截图在客户端 OCR 后以 `text/plain` 推送。
8. **Open Finance connector**：实现 consents + accounts + `transactions-current`（PagBank 端点见 §6.1）；映射 `transactionId → external_id/source_ref`、`partieCnpjCpf → counterparty.document`、`codeISPB → counterparty.ispb`（不要用 `partieCompeCode`）、`transactionAmount.amount`、`transactionDateTime`、`transactionName → description`；**不映射 E2E**，除非 `transactionId` 本身匹配 E2E 模式；对 PagBank 的 `transactionName` 做展示，不解析为结构化字段。
9. **Canonical 模型增加 `source_ref` 与 `txid`**：`e2e_id` 只接受 `E`/`D` 开头 32 字符；`tx_id`（EDI）与 `txid`（API Pix）分开存；`transactionId`（OF）按 CONTRACT 的规则处理——若它本身匹配 `e2e_id` 模式就当 history entry，否则作为 Unconfirmed 的 `external_id`，绝不强行当 E2E；冲突时以带 E2E 的源为准。
10. **凭据/证书生命周期**：Pix token 1 年、mTLS 证书（PagBank 签发）；Connect 文档说换新证书会立即失效旧证书，PIX 证书是否同一策略未确认；无论哪种都要提前 30 天告警；EDI token 与账户 token 分开管理。
11. **接入 runbook**：Pix API → Pipefy `z7Uas1lI`（SLA 2 工作日）；Transfers → 商业执行经理；EDI → Pipefy “Novas Ativações - EDI”（1xN token）+ 商户账号；生产 → homologação（4 工作日）。把这些写成 connector 的 onboarding checklist。
12. **产品/合规文案**：不要对个人 PagBank 用户承诺“连接账户 API”；个人只承诺“收据导入 + Open Finance”；Pix API 只对商户/MEI 宣传；EDI 只对商户结算，不当个人流水。
13. **测试夹具**：构造带 `Código da transação Pagbank` UUID 陷阱的收据、带 `de` 变体的收据、无时区 `horario` 的回调、`valor` 为 `"1200"` 与 `"1.10"` 两种回调、裸数组回调（验证归一化到 `{"pix":[...]}`）、`pix[]` 带 `pagador` 的 cobrança 响应、`VALIDADO=FALSE` 的 EDI 响应；不要用真实个人数据。

### 8.3 主要风险

- **文档消失**：Pix API 的正式参考页 404；Postman collection 是 2021-2022 年的，可能与当前生产有差异。接入前必须用 Sandbox 重新验证每个端点与回调体。
- **`valor` 标度不一致**：回调示例同时出现十进制与整数型字符串；错误乘 100 会产生 100 倍金额。必须保留原串并做双向校验（与 cobrança 的 `valor.original` 对账）。
- **E2E 只在两条路径可靠**：API Pix 的 `GET /cob/{txid}` 的 `pix[]` 与 webhook 的 `endToEndId`；EDI/OF/Transfers 都没有 E2E。
- **回调认证只有 mTLS**：没有 HMAC/共享密钥；接收端如果终止 TLS 在负载均衡器，必须把客户端证书传到应用层校验，否则任何人都能伪造 POST。
- **与 CONTRACT 的信封不兼容**：CONTRACT 的 BCB Pix webhook 入口要求 `{"pix":[...]}`；PagBank 回的是裸数组。必须在 adapter 层归一化，或新增 PagBank 专用入口；否则回调会被 400。
- **个人账户无 API**：这是产品承诺的硬边界；收据是图片型，OCR 质量决定覆盖率。

---

## 参考 URL 汇总

- PagBank Developers 总览：<https://developer.pagbank.com.br/docs/apis-pagbank>
- 环境：<https://developer.pagbank.com.br/docs/ambientes-disponiveis>
- 证书：<https://developer.pagbank.com.br/docs/certificado-digital>
- 建号/ homologação：<https://developer.pagbank.com.br/docs/crie-sua-conta-pagbank>、<https://developer.pagbank.com.br/docs/solicitar-homologacao>
- EDI：<https://developer.pagbank.com.br/docs/edi>、<https://developer.pagbank.com.br/docs/api-do-extrato-edi>、<https://developer.pagbank.com.br/docs/cenarios-de-teste>
- EDI 手册：<https://drive.google.com/file/d/1Hs5YwxM2Jy3MD2U_QsBqOaCnWzFa_5jC/view>
- Transfers：<https://developer.pagbank.com.br/docs/transferencias>、<https://developer.pagbank.com.br/reference/introducao-api-transferencias>、<https://developer.pagbank.com.br/reference/criar-transferencia>、<https://developer.pagbank.com.br/reference/consultar-transferencia-pelo-id>、<https://developer.pagbank.com.br/reference/consultar-transferencia-pelo-id-do-cliente-ou-periodo>、<https://developer.pagbank.com.br/reference/obter-access-token-para-transferencia>、<https://developer.pagbank.com.br/reference/objeto-transferencia>
- Pix API collection：<https://documenter.getpostman.com/view/10863174/TVetc6HV>
- Pix 凭据表单：<https://app.pipefy.com/public/form/z7Uas1lI>
- 状态页：<https://status.pagbank.com.br/>
- 论坛（Pix 端点/txid）：<https://developer.pagbank.com.br/discuss/61d6e45d4c109e0020bc418e>
- 论坛（Pix webhook 回调体）：<https://developer.pagbank.com.br/discuss/62968c567304160029046d63>
- 论坛（Pix webhook 注册）：<https://developer.pagbank.com.br/discuss/6740ff06eba283006b2b02a7>
- 收据帮助：<https://faq.pagbank.com.br/duvida/como-ver-o-comprovante-de-um-pix/1084>、<https://faq.pagbank.com.br/duvida/como-consultar-o-compartilhar-o-comprovante-de-uma-transacao/926>
- 对账单导出：<https://blog.pagbank.com.br/extrato-pagbank>
- 收据样本：third-party upload (URL withheld)、third-party upload (URL withheld)、third-party upload (URL withheld)
- Open Finance 目录：<https://api.directory.openbankingbrasil.org.br/participants>
- Open Finance accounts schema：<https://github.com/OpenBanking-Brasil/openapi/blob/main/swagger-apis/accounts/2.5.0-beta.2.yml>
- 聚合器：<https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage>、<https://docs.klavi.ai/connect/participant-institutions>、<https://openi.com.br/integracoes/pagbank>
- 账户页：<https://pagbank.com.br/conta-digital/conta-digital-gratis>、<https://pagbank.com.br/conta-digital/conta-pj-gratis>

---

## Unverified

以下条目在公开材料中无法确认，JSON 中相应字段用 `unknown` 或保守值：

1. **API Pix 是否对 PF/CPF 卖家开放**：公开 collection/表单只写“empresa/Nome Fantasia”；MEI/CPF 卖家是否可获批未证明。
2. **API Pix 列表的最大时间窗口**：`GET /instant-payments/pix` 与 `GET /instant-payments/cob` 只要求 `inicio`/`fim`，未写最大跨度。
3. **API Pix 的数据保留期**：没有公布历史可查多久。
4. **Webhook 重试策略**：次数、间隔、超时、失败后是否重放，均未公开。
5. **回调 `valor` 的确定标度**：示例 `"1.10"`、`"1200"`、`"1500"` 不一致；无法确定生产环境是十进制字符串还是“分”。
6. **回调 `horario` 的时区**：示例无 offset；无法确定是 UTC 还是 `America/Sao_Paulo`。
7. **PIX mTLS 证书的有效期/轮换策略**：Connect 文档的 2 年规则是否适用于 PIX 证书未证明。
8. **`TX_ID`（EDI）与 BCB E2E 的关系**：手册只称“Código único para identificação de transações PIX”，示例为 32 位数字；是否在生产中等于 E2E 未证明。
9. **EDI 是否覆盖非销售的 Pix 收款**（例如个人账户收到的普通 Pix）：手册只描述“vendas do arranjo PIX”；数字账户流水不在 EDI 范围内。
10. **Transfers API 的列表是否包含 App/网银手工发起的 Pix**：文档只说“transferências vinculadas a um cliente ou período”，未明确来源。
11. **Transfers 通知回调的 payload**：只知有 `notification_urls`，没有公开 schema；是否带 E2E 未知。
12. **个人账户的 statement API**：未找到任何公开 JSON API；不能证明“绝对不存在”，但公开门户没有。
13. **邮件收据**：没有官方说明；Reclame Aqui 的客户转述不能作为“否”的证据。
14. **PagBank 收据的文本层 PDF**：公开样本都是图片型 PDF；App/网页是否在某些路径生成带文本层 PDF 未证明。
15. **Belvo 是否支持 PagBank**：公开站点/文档未找到明确条目，`developers.belvo.com` 的 institutions 路径 404。
16. **Celcoin 是否把 PagBank 列为支持**：其 Open Finance 文档是通用“Marcas no Diretório”，没有公开 PagBank 列表。
17. **Open Finance `transactionId` 是否在 PagBank 实现中等于 E2E**：标准 schema 定义为机构自定义；PagBank 未公开映射。
18. **PagBank 的 API Pix 是否与 BCB 2.1.0 完全兼容**：collection 自述遵循 2.1.0，但路径前缀、OAuth 路径、回调体均已偏离；未逐项验证所有错误码/状态机。
19. **列表响应的 `endToEndId` 真实格式**：collection 列表示例是 32 位十六进制、不带 `E`；单笔 `GET /pix/{e2eid}` 示例是标准 `E...`。是旧示例/脱敏还是 PagBank 的真实差异，未验证。

---
