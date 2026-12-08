# Itaú Unibanco — DREX compatibility reconnaissance

Data: 2026-12-07 (UTC-3). Escopo: só Itaú Unibanco. Nada foi alterado no repositório.
Método: portal oficial (`devportal.itau.com.br`), contrato OpenAPI oficial espelhado, documentação
de credenciais do próprio portal, manual antigo da API Pix (cópia pública), código-fonte aberto do
ACBr, fóruns de integradores e diretório oficial do Open Finance Brasil.

**Como o portal foi lido.** As páginas de detalhe de API do portal exigem login
(`devportal.itau.com.br/nossas-apis/<slug>` devolve o shell SPA; ver §9). O conteúdo editorial
das páginas públicas foi lido pelo próprio *prerender* do portal, que é público:
`https://devportal.itau.com.br/baas/__snapshots/<arquivo>.desktop.json` (manifesto de rotas com
`geradoEm: 2026-12-01T22:01:05.722Z` no bundle `https://devportal.itau.com.br/baas/_x/index-YMRRq9O0.js`).
Cada citação abaixo aponta também para a URL canônica da página.

---

## 1. Identidade

| Campo | Valor | Fonte |
|---|---|---|
| Razão social (participante Pix) | `ITAÚ UNIBANCO S.A.` | `server/data/participants.json` (`ispb: 60701190`); [diretório OF Brasil](https://data.directory.openbankingbrasil.org.br/participants) (`OrganisationName: ITAU UNIBANCO S.A.`, `LegalEntityName: ITAÚ UNIBANCO S.A.`) |
| ISPB | `60701190` | `server/data/participants.json`; diretório OF (`RegistrationId: 60701190`, `RegistrationNumber: 60701190000104`) |
| CNPJ do banco | `60.701.190/0001-04` | [diretório OF](https://data.directory.openbankingbrasil.org.br/participants) |
| CNPJ da holding (rodapé do portal) | `60.872.504/0001-23` | [rodapé do devportal](https://devportal.itau.com.br/baas/) |
| Segmentos | pessoal **e** empresa | [help PF de comprovantes](https://www.itau.com.br/atendimento-itau/para-voce/pagamentos-transferencias/como-consulto-meus-comprovantes-de-pagamentos-e-transferencias); [página Pix do portal, "empresas correntistas"](https://devportal.itau.com.br/baas/catalog/home-product/p/pix/) |

Não existe segundo ISPB de Pix para as marcas do grupo. O diretório oficial do Open Finance
registra **um único** `OrganisationId` (`9c721898-9ce0-50f1-bf85-05075557850b`) e um único
`RegistrationId` (`60701190`) para todas as marcas, com `CustomerFriendlyName`:
`Itaú`, `Itaucard`, `Itaú Empresas`, `Íon`, `Itaú Emps`, `Itaú BBA`, `Porto Bank`, `Rede` etc.
([diretório](https://data.directory.openbankingbrasil.org.br/participants)).

Consequência para o DREX: a regra de ISPB do contrato (`server/data/participants.json`) aceita
`60701190` para qualquer conta Itaú; não há ISPB separado para Itaucard/Itaú BBA no arranjo Pix.

---

## 2. API Pix do Banco Central (lado recebedor)

### 2.1 Oferta e público

- **Oferecido: sim.** O produto "Pix" do portal lista "Recebimentos Pix — APIs padronizadas do
  Banco Central para emissão, alteração, devolução, notificação e consultas de QR Codes e
  transferências Pix" ([página do produto](https://devportal.itau.com.br/baas/catalog/home-product/p/pix/),
  [snapshot](https://devportal.itau.com.br/baas/__snapshots/baas_catalog_home_product_p_pix.desktop.json)).
- **Quem:** a página divide em três públicos: **clientes** ("empresas correntistas do Itaú"),
  **parceiros** (empresas que operam em nome de clientes Itaú) e **participantes indiretos**
  (IPs/fintechs que usam o Itaú como participante direto). **Não há opção para pessoa física.**
  ([página do produto](https://devportal.itau.com.br/baas/catalog/home-product/p/pix/)).
- **MEI:** não documentado. MEI é PJ com CNPJ e conta PJ, mas a liberação é comercial e por
  contrato; nenhuma página do Itaú diz "MEI". Marcado como não verificado (§9).
- **Como o cliente obtém credenciais (dois caminhos coexistentes):**
  1. **Pix/API de cobrança (processo comercial):** "entre em contato com o comercial da sua conta
     para solicitar as credenciais de utilização e acesso ao portal"
     ([página do produto](https://devportal.itau.com.br/baas/catalog/home-product/p/pix/)).
     O gerente abre um protocolo por API (`IT-000000000`) e envia por e-mail a planilha
     "Credencial e Token.xlsx" com `CREDENCIAL`, `VALIDADE` e `TOKEN`
     ([Vehro](https://www.vehro.com.br/faq/c1091ee6-dfb1-7fed-fae2-c6a705ceb8f2/integrar-o-itau-pela-api-(extrato,-cobranca-e-pix));
     [Tecnospeed](https://atendimento.tecnospeed.com.br/hc/pt-br/articles/27385139166487-341-Ita%C3%BA)).
     O token temporário vale **7 dias**
     ([Tecnospeed](https://atendimento.tecnospeed.com.br/hc/pt-br/articles/27385139166487-341-Ita%C3%BA);
     [glossário do portal](https://devportal.itau.com.br/baas/__snapshots/conceitos.desktop.json));
     o certificado é emitido com CSR + token
     ([guia oficial de credenciais](https://devportal.itau.com.br/baas/__snapshots/guia_de_criacao_de_credencial_e_certificado.desktop.json)).
  2. **Autosserviço (nova experiência, citada explicitamente para Extrato):** Admin cria a
     aplicação, escolhe CNPJs e produtos, cria `Client ID`/`Client Secret`; a emissão do
     certificado exige aprovação de um perfil **Owner** no Bankline
     (`Conta Corrente > Configurações e Acessos > Configurar Produtos e Serviços > Integrações e Acessos a APIs`).
     A solicitação expira em **7 dias**; depois da aprovação o certificado tem que ser emitido em
     **72 horas**; validade do certificado **365 dias**, renovável a partir de **30 dias** antes do
     vencimento ([guia oficial](https://devportal.itau.com.br/baas/__snapshots/guia_de_criacao_de_credencial_e_certificado.desktop.json)).
     A página do certificado diz "Vai gerar credenciais e certificado para **Extrato**? Já tem
     acesso à nova experiência? Siga o guia do autosserviço para Extrato"
     ([página](https://devportal.itau.com.br/certificado-dinamico),
     [snapshot](https://devportal.itau.com.br/baas/__snapshots/certificado_dinamico.desktop.json)) —
     ou seja, o autosserviço público documentado é o de Extrato; para Pix o caminho indicado
     continua sendo o comercial.

### 2.2 OAuth, escopos e certificado

| Item | O que a documentação publicada diz | Fonte |
|---|---|---|
| Fluxo | OAuth 2.0 `client_credentials` + mTLS (RFC 8705), com **`private_key_jwt`** no manual antigo | [manual v1](https://www.passeidireto.com/arquivo/93573660/manual-api-recebimentos-pix-itau-v-1); [primeira chamada](https://devportal.itau.com.br/como-fazer-a-primeira-chamada-a-uma-api) |
| Token | `POST https://sts.itau.com.br/api/oauth/token` (exemplo oficial de 2026), `grant_type=client_credentials`, `--cert`/`--key` mTLS. Variantes usadas por integradores: `https://sts.itau.com.br/as/token.oauth2` (produção) e `https://devportal.itau.com.br/api/jwt` (sandbox); o `tokenUrl` do contrato é `https://oauthd.itau/identity/connect/token`, host interno | [comunicado 2026](https://devportal.itau.com.br/certificados-apis-expiracao-2026); [ACBr `ACBrPIXPSPItau.pas`](http://svn.code.sf.net/p/acbr/code/trunk2/Fontes/ACBrPIXCD/ACBrPIXPSPItau.pas); [OpenAPI v2.41.15](https://raw.githubusercontent.com/tiagoskabrazil/pixrecebimentos-itau/main/docs/openapi_pix_recebimentos_ext_v2.json) |
| Validade do token | **5 minutos** | [manual v1](https://www.passeidireto.com/arquivo/93573660/manual-api-recebimentos-pix-itau-v-1); [guia de certificado](https://devportal.itau.com.br/baas/__snapshots/certificado_dinamico.desktop.json) ("renovando o token a cada 5 minutos") |
| Emissão do certificado | CSR → `POST https://sts.itau.com.br/seguranca/v1/certificado/solicitacao` com `Authorization: Bearer <token temporário>` | [guia de certificado](https://devportal.itau.com.br/baas/__snapshots/certificado_dinamico.desktop.json); [ACBr `ACBrPIXPSPItau.pas`](http://svn.code.sf.net/p/acbr/code/trunk2/Fontes/ACBrPIXCD/ACBrPIXPSPItau.pas) (`/seguranca/v1/certificado`, `/seguranca/v2/certificado`, `/solicitacao`, `/renovacao`) |
| Certificado de cliente | "certificado dinâmico" emitido pelo Itaú, validade 365 dias; a cadeia TLS do servidor Itaú passa a ser **GlobalSign Root R46** + **GlobalSign GCC R46 OV TLS CA 2025** | [tutorial da cadeia](https://devportal.itau.com.br/baas/__snapshots/tutorial_cadeia_de_certificados.desktop.json); [aviso 2026](https://devportal.itau.com.br/baas/__snapshots/certificados_apis_expiracao_2026.desktop.json) |
| Scopes | **Nenhum escopo publicado.** O contrato OpenAPI declara `oauth2.clientCredentials.scopes = {}` e, por operação, um esquema `APIGatewaySTSAuthorizer` (basic), provável artefato do gateway | [OpenAPI v2.41.15](https://raw.githubusercontent.com/tiagoskabrazil/pixrecebimentos-itau/main/docs/openapi_pix_recebimentos_ext_v2.json) |
| Escopos do padrão BCB | O padrão define escopos como `pix.read`, `pix.write`, `webhook.read`, `webhook.write`, `cob.*`, `cobv.*`, `loc.*`…; o Itaú **não os reproduz** na documentação pública | [BCB OpenAPI 2.10.0](https://raw.githubusercontent.com/bacen/pix-api/2.10.0/openapi.yaml) |
| Liberação por escopo | Integradores relatam que "os escopos podem ainda não ter sido liberados" após o certificado, com até **2 dias úteis** | [Vehro](https://www.vehro.com.br/faq/c1091ee6-dfb1-7fed-fae2-c6a705ceb8f2/integrar-o-itau-pela-api-(extrato,-cobranca-e-pix)) |

Headers exigidos nas chamadas (documentados no comunicado oficial de 2026 e no manual):

```
Authorization: Bearer <access_token>
x-itau-apikey: <client_id>          # sem "Bearer"
x-itau-correlationID: <uuid v4>     # diferente a cada requisição
x-itau-flowID: <uuid v4>
```

Fontes: [comunicado 2026, exemplo cURL](https://devportal.itau.com.br/baas/__snapshots/certificados_apis_expiracao_2026.desktop.json);
[manual v1, "Parâmetros comuns de cabeçalho"](https://www.passeidireto.com/arquivo/93573660/manual-api-recebimentos-pix-itau-v-1).

### 2.3 Endpoints publicados (contrato OpenAPI oficial, versão 2.41.15)

Base de produção: `https://secure.api.itau/pix_recebimentos/v2` (o campo `servers` do contrato tem
um erro de digitação, `https:/secure.api.itau/...`, com uma barra só; a base correta aparece no Postman/fóruns e no
código do ACBr). Base de sandbox:
`https://devportal.itau.com.br/sandboxapi/pix_recebimentos_ext_v2/v2`.
Em 2026 o host de produção muda para `https://secure.gateway.api.itau` (prazo 15/09/2026).

| Método | Caminho | Observação |
|---|---|---|
| GET | `/pix` | lista Pix recebidos; `inicio` e `fim` **obrigatórios**; `txid`, `txidPresente`, `devolucaoPresente`, `cpf`, `cnpj`, `paginacao.paginaAtual`, `paginacao.itensPorPagina`; header `x-correlationID` |
| GET | `/pix/{e2eid}` | um Pix pelo `endToEndId` |
| PUT/GET | `/pix/{e2eid}/devolucao/{id}` | devolução |
| PUT/GET/DELETE | `/webhook/{chave}` | cadastro/consulta/remoção do webhook por chave DICT |
| GET | `/webhook` | lista webhooks |
| POST/PUT/PATCH/GET | `/cob`, `/cob/{txid}`, `/cob/{txid}/qrcode` | cobrança imediata |
| PUT/PATCH/GET | `/cobv/{txid}`, `/cobv`, `/cobv/{txid}/qrcode` | cobrança com vencimento |
| POST/GET/DELETE | `/loc`, `/loc/{id}`, `/loc/{id}/txid` | locations |
| GET/PUT/PATCH | `/lotecobv`, `/lotecobv/{id}` | lote de cobrança com vencimento |

Fonte: [OpenAPI v2.41.15](https://github.com/tiagoskabrazil/pixrecebimentos-itau/blob/main/docs/openapi_pix_recebimentos_ext_v2.json)
(espelho público do contrato oficial; `info.sandbox-url` = `https://devportal.itau.com.br/sandboxapi/pix_recebimentos_ext_v2/v2`).
O portal confirma que o produto é "APIs padronizadas do Banco Central"
([página do produto](https://devportal.itau.com.br/baas/catalog/home-product/p/pix/)).

### 2.4 Webhook: cadastro, autenticação, retry

- **Cadastro:** `PUT /webhook/{chave}` com corpo `{"webhookUrl": "https://..."}`; a chave tem que
  ser uma chave DICT **válida e pertencente ao recebedor**. Em 2021 o Itaú aceitava apenas o
  **CNPJ** como parâmetro de path e permitia **uma URL por aplicação**, segundo a discussão #411 do
  repositório do BCB ([discussion #411](https://github.com/bacen/pix-api/discussions/411#discussioncomment-1716723)). Um integrador relatou `400
  WebhookOperacaoInvalida` com chave aleatória formatada e sucesso ao usar a chave CNPJ; o corpo de
  erro é o padrão BCB (`https://pix.bcb.gov.br/api/v2/error/WebhookOperacaoInvalida`, com
  `correlationId` e `violacoes`)
  ([fórum ACBr](https://www.projetoacbr.com.br/forum/topic/80638-cadastrar-webhook-do-pix-do-itau-pelo-postman/)).
- **Corpo do callback:** o contrato do Itaú **não define `callbacks`** (`callbacks: null` em
  `PUT /webhook/{chave}`), então o envelope e o sufixo não estão documentados pelo banco; vale o
  padrão BCB: `POST {webhookUrl}/pix` com `{"pix":[...]}`
  ([OpenAPI Itaú](https://raw.githubusercontent.com/tiagoskabrazil/pixrecebimentos-itau/main/docs/openapi_pix_recebimentos_ext_v2.json);
  [BCB 2.10.0](https://raw.githubusercontent.com/bacen/pix-api/2.10.0/openapi.yaml)).
- **Autenticação do callback:** mTLS. O contrato BCB diz que o callback "está protegido por uma
  camada de autenticação mTLS" e não usa OAuth (`security: []`); o Itaú declara implementar as
  "APIs padronizadas do Banco Central". O Itaú também fala de um **"certificado webhook da sua
  empresa"**, separado do certificado dinâmico mTLS, no aviso de 2026
  ([aviso](https://devportal.itau.com.br/baas/__snapshots/certificados_apis_expiracao_2026.desktop.json);
  [BCB](https://raw.githubusercontent.com/bacen/pix-api/2.10.0/openapi.yaml)).
  Não há header token, HMAC nem IP allowlist documentados para o callback; a restrição de IP do
  portal é para o **cliente chamar o Itaú** (opcional, IPv4, por aplicação)
  ([guia de criação de aplicação](https://devportal.itau.com.br/baas/__snapshots/guia_de_criacao_de_aplicacao.desktop.json)).
- **Retry:** não documentado. O contrato não tem nenhum texto de retry/tentativa, e o padrão BCB
  deixa o SLA para cada PSP ([BCB 2.10.0](https://raw.githubusercontent.com/bacen/pix-api/2.10.0/openapi.yaml)).
  Um caso real: o registro do webhook do Itaú passa por um barramento interno e recusou uma URL com
  query string com "There is a target registered using same product_name, target_name and
  message_type" ([fórum ACBr](https://www.projetoacbr.com.br/forum/topic/80638-cadastrar-webhook-do-pix-do-itau-pelo-postman/)).

### 2.5 Desvios de payload documentados

O único modelo público de Pix recebido do Itaú é o schema `pix` do contrato v2.41.15. Comparado
com o schema `Pix` do BCB 2.10.0:

| Campo | Itaú | BCB 2.10.0 | Efeito |
|---|---|---|---|
| `endToEndId`, `valor`, `horario` | obrigatórios | obrigatórios | igual |
| `chave` | **obrigatório** | opcional | um validador estrito do BCB aceita payload sem `chave`; o do Itaú não |
| `infoPagador` | **obrigatório** | opcional | idem |
| `txid` | opcional | opcional | igual |
| `componentesValor` | presente | presente | igual |
| `devolucoes[]` | `id`, `rtrId`, `valor`, `status` obrigatórios; `horario` opcional | `horario` **obrigatório** | Itaú é mais frouxo na devolução |
| Envelope do callback | não definido (`callbacks: null`) | `{"pix":[...]}` | não há desvio documentado; o Itaú não publica o corpo |

Fontes: [OpenAPI Itaú](https://raw.githubusercontent.com/tiagoskabrazil/pixrecebimentos-itau/main/docs/openapi_pix_recebimentos_ext_v2.json);
[BCB 2.10.0](https://raw.githubusercontent.com/bacen/pix-api/2.10.0/openapi.yaml).
Não foi encontrado nenhum campo renomeado, envelope alternativo, sufixo de path diferente de `/pix`
ou HMAC documentado pelo Itaú.

### 2.6 Lista de recebidos (`GET /pix`), janela e retenção

- **Existe:** sim. `inicio`/`fim` obrigatórios (RFC 3339), paginação com `paginaAtual` (default 0)
  e `itensPorPagina` (default **100**); não há máximo publicado no contrato do Itaú.
- **Janela máxima:** **não documentada** pelo Itaú; o padrão BCB também não fixa um máximo (só
  proíbe `fim < inicio` e limita `itensPorPagina` a 1000 no BCB; o Itaú não repete esse limite).
- **Retenção:** **não documentada**. O único prazo próximo é o de devolução: "todas as transações
  recebidas nos últimos **noventa dias**"
  ([manual v1](https://www.passeidireto.com/arquivo/93573660/manual-api-recebimentos-pix-itau-v-1)).
  Isso é prazo de devolução, não de consulta.
- **Sandbox:** existe (`/sandboxapi/pix_recebimentos_ext_v2/v2`), mas chamadas anônimas recebem
  `403 AccessDeniedException` do API Gateway, sem `WWW-Authenticate` — compatível com exigência de
  certificado de cliente, mas não é prova documental (teste em 2026-12-08).

---

## 3. Pix enviado pelo correntista

### 3.1 Iniciação (API de pagamentos)

O produto "Pagamentos, Transferências e Liquidações" (`itau-ep9-gtw-sispag-ext`) é descrito como
"Realize a inclusão de transferências Pix e QR Codes para pagamentos"
([página do produto](https://devportal.itau.com.br/baas/catalog/home-product/p/pix/)).
É **iniciação**, não extrato: o portal não publica endpoint de listagem de Pix enviados nem
webhook de status para esse produto. O contrato e os campos ficam atrás de login.

### 3.2 Listagem de Pix enviados (a melhor evidência pública)

O manual "API Recebimentos — Cash Management" (v1, 01/09/2020, cópia pública) documenta:

`GET /cash_management/v1/lancamentos_pix` — "API responsável por listar os lançamentos Pix
(**débitos e créditos Pix**)".

Parâmetros: `id_conta` (obrigatório; **ISPB 8 + agência 4 + conta 13 = 25 dígitos**), `visao`
(`emissor`/`pagador`), `tipo_lancamento` (`pagamento`/`devolução`), `tipo_operacao`
(`debito`/`credito`), `data_lancamento` (range `AAAA-MM-DD;AAAA-MM-DD`), `id_documento`, `page`,
`page_size`.

Resposta (exemplo real do manual):

```json
{
  "id_documento": "4b3740e2-51ba-320e-8824-48c8324ad793",
  "tipo_lancamento": "pagamento",
  "visao": "emissor",
  "tipo_operacao": "credito",
  "detalhe_pagamento": {
    "id_pagamento": "af9341d6-...",
    "id_transferencia": "19ab3d07-...",
    "codigo_controle_camara": "E6070119020200713151432295041629",
    "data": "2020-07-13T15:13:13.212",
    "valor": 1000,
    "favorecido": {
      "numero_documento": "12245870003",
      "nome": "BELLARMINO ALCANTARA MACHADO",
      "codigo_ispb": "60701190",
      "nome_instituicao_financeira": "BANCO ITAU",
      "tipo_conta": "corrente", "agencia": "3977", "conta": "0057213", "digito_verificador": "4"
    }
  }
}
```

`codigo_controle_camara` é o **endToEndId** (32 caracteres, `E6070119…`). O manual declara listar
"débitos e créditos Pix"; com `tipo_operacao=debito` e `visao=pagador` a mesma listagem deve
cobrir Pix **enviados** (inferência a partir do texto do manual, não um exemplo de débito
publicado). O manual lista também
`GET /cash_management/v1/lancamentos_pix/{id_lancamento_pix}` (detalhe),
`GET /cash_management/v1/movimentos_pix` e `GET /cash_management/v1/resumo_pix`.

Fonte: [manual v1, linhas ~2964–3060 do texto extraído](https://www.passeidireto.com/arquivo/93573660/manual-api-recebimentos-pix-itau-v-1).
**Ressalva:** é uma cópia de 2020 hospedada por terceiro, não a documentação vigente. O ACBr
relata que o Itaú recomendou, em 2026, a "API Conciliação v1 Externo (Pix)"
(`https://devportal.itau.com.br/nossas-apis/itau-ep9-api-conciliacao-v1-externo`), que devolve
"informações muito mais detalhadas … incluindo valor pago, descontos"
([fórum ACBr, 22/06/2026](https://www.projetoacbr.com.br/forum/topic/93031-atualiza%C3%A7%C3%A3o-acbr-ita%C3%BA-%E2%80%93-migra%C3%A7%C3%A3o-da-api-francesa-para-api-boleto-v1-e-concilia%C3%A7%C3%A3o-pix/)).
Não foi possível confirmar se `lancamentos_pix` continua ativo em 2026.

### 3.3 Existe webhook de Pix enviado?

**Não documentado.** O webhook do Itaú é "aviso de recebimentos pix"
([OpenAPI Itaú, `GET /webhook`](https://raw.githubusercontent.com/tiagoskabrazil/pixrecebimentos-itau/main/docs/openapi_pix_recebimentos_ext_v2.json)),
e o padrão BCB só notifica Pix recebidos ([BCB 2.10.0](https://raw.githubusercontent.com/bacen/pix-api/2.10.0/openapi.yaml)).
Para enviados, o caminho é poll na listagem (§3.2) ou o detalhe por `id`.

---

## 4. API de extrato

- **Existe para PJ.** O portal mantém uma jornada de credenciais especificamente para "Extrato"
  (autosserviço) ([página do certificado](https://devportal.itau.com.br/certificado-dinamico)) e a
  integração é feita por produto contratado, com credencial e certificado por API
  ([guia oficial](https://devportal.itau.com.br/baas/__snapshots/guia_de_criacao_de_credencial_e_certificado.desktop.json)).
- **Quem pode usar:** empresa (conta PJ do mesmo CNPJ da credencial). O relato operacional mais
  detalhado: a conta precisa ser do **mesmo CNPJ** do pedido; a chamada busca os **últimos 30
  dias** por vez; o formato da conta é `agência (4) + 00 + conta (5) + dígito (1)`
  ([Vehro](https://www.vehro.com.br/faq/c1091ee6-dfb1-7fed-fae2-c6a705ceb8f2/integrar-o-itau-pela-api-(extrato,-cobranca-e-pix))).
- **Campos:** não publicados. Não há contrato público do extrato do Itaú, e as páginas de API
  exigem login. **Não foi possível confirmar** se a linha do extrato carrega `endToEndId`, nome,
  documento e banco do contraparte.
- **O que carrega E2E com certeza:** a listagem Pix do §3.2 (`lancamentos_pix`), com
  `codigo_controle_camara` = E2E e o bloco `favorecido`/`solicitante` (nome, documento, ISPB,
  instituição, agência, conta).
- **IaaS não é o extrato do correntista:** `itau-bs1-api-iaas-bank-statement-v1-externo` é o
  extrato das contas de pagamento que o parceiro BaaS cria para os **clientes dele**
  ([página IaaS](https://devportal.itau.com.br/baas/catalog/home-product/p/iaas/)), não da conta
  do dono no Itaú.
- **Open Finance** também entrega transações de conta, mas sem E2E: o `transactionId` do padrão é
  definido pela instituição e não é o `endToEndId`
  (pesquisa do repo em `docs/research/open-finance-accounts-api.md`;
  [OFB accounts 2.4.0](https://raw.githubusercontent.com/OpenBanking-Brasil/openapi/main/swagger-apis/accounts/2.4.0.yml)).

---

## 5. Comprovantes

O repositório já tem a seção Itaú em `docs/research/receipt-layouts.md` (§2.2; o repo registra 4
variantes, das quais 3 têm amostra pública). O que segue **verifica e estende**, sem copiar.

### 5.1 Como o app e o internet banking compartilham

Página oficial de ajuda (lida em 2026-12-07, UTC-3):

- **App:** `Extrato` → `Comprovantes` → "todos os seus comprovantes dos **últimos 3 meses**".
- **Internet Banking:** `Comprovantes` → `pasta de comprovantes` → "todos os seus comprovantes dos
  **últimos 24 meses**".

Fonte: [Itaú — como consulto meus comprovantes](https://www.itau.com.br/atendimento-itau/para-voce/pagamentos-transferencias/como-consulto-meus-comprovantes-de-pagamentos-e-transferencias).

O formato do compartilhamento não é nomeado pela página. As amostras públicas reais são **PDF**;
`pdftotext` confirma camada de texto nas amostras Empresas e Sispag, e a amostra App PF também é um
PDF (a página 2 do documento de licitação)
(`docs/research/receipt-layouts.md` §1.5;
amostra App PF: third-party upload (URL withheld);
amostra Empresas: third-party upload (URL withheld);
amostra Sispag: third-party upload (URL withheld)).

### 5.2 Rótulo do endToEndId

`ID da transação` nos três layouts. Posição e quebra:

| Layout | Rótulo | Valor |
|---|---|---|
| App PF | `ID da transação:` | mesma linha, entre `Autenticação:` e `Realizada em:` |
| Empresas (impresso) | `ID da transação` | linha própria; valor na linha seguinte |
| Sispag | `ID da transação:` | linha própria; valor na linha seguinte |

Armadilhas no mesmo documento: `Autenticação` / `Autenticação no comprovante` (hex de 40), `Controle`
(15 dígitos), `Identificação no comprovante` (TxId ou descrição livre). O ID de um comprovante de pagamento começa com
`E` e tem 32 caracteres; nesta amostra do App PF o prefixo é `E60701190…` (ISPB do Itaú, pagador)
(`docs/research/receipt-layouts.md` §2.2).

### 5.3 E-mail de comprovante

**Não confirmado.** Nenhuma página oficial do Itaú encontrada diz que o comprovante é enviado por
e-mail; as páginas de ajuda só descrevem consulta e compartilhamento nos canais digitais. A
pesquisa do repo também marca Itaú como "未见"
(`docs/research/receipt-layouts.md` §1.6).

### 5.4 Amostra real publicada

**Sim**, há três amostras reais em URLs públicas (as mesmas usadas pelo repo):

1. App PF: third-party upload (URL withheld) (página 2).
2. Empresas impresso: third-party upload (URL withheld).
3. Sispag: third-party upload (URL withheld).

Nenhuma é publicada pelo próprio Itaú; são documentos de terceiros que contêm o comprovante.

---

## 6. Open Finance

- **É transmissor de dados: sim.** O diretório oficial do Open Finance Brasil tem
  `ITAU UNIBANCO S.A.` com status `Active` e as famílias de API `accounts` **2.5.1**
  (`https://secure.opf.api.itau/open-banking/accounts/v2/accounts/{accountId}/transactions-current`),
  `consents` 3.3.1, `resources` 3.1.0, `customers-*` 2.3.0, além de cartões, empréstimos,
  financiamentos, investimentos e câmbio
  ([diretório](https://data.directory.openbankingbrasil.org.br/participants)).
  A página do portal lista "Contas pessoa natural" e "Contas pessoa jurídica" entre os produtos
  ([Open Finance Itaú](https://devportal.itau.com.br/nossas-apis/openfinance),
  [snapshot](https://devportal.itau.com.br/baas/__snapshots/nossas_apis_openfinance.desktop.json)).
- **Também é ITP:** o diretório traz `payments-consents` 5.0.0,
  `payments-pix` 5.0.0 e `payments-pix-recurring-payments` 2.2.1, e as flags
  "Habilitada para Iniciação de Pagamento" e "ITP - JSR"
  ([diretório](https://data.directory.openbankingbrasil.org.br/participants)).
- **Agregadores com API de desenvolvedor que listam o Itaú:**

| Agregador | Como o Itaú aparece | Fonte |
|---|---|---|
| **Pluggy** | `Itaú` (Pessoal, Empresarial) com Accounts/Transactions/Credit Cards/Investments; `Itaú BBA` (Empresarial); `Itaú Emps` (Empresarial). O conector **direto** de PF do Itaú foi descontinuado em 2026; o de Open Finance permanece | [cobertura OF](https://docs.pluggy.ai/pt/docs/open-finance/institutions-coverage); [changelog 2026.07](https://docs.pluggy.ai/en/changelog#2026.07) |
| **Belvo** | `ofitau_br_retail` e `ofitau_br_business`, **não-BETA**, histórico de **12 meses**; `ofitaucard_br_retail` | [instituições Brasil](https://developers.belvo.com/products/aggregation_brazil/aggregation-brazil-institutions) |
| **Klavi** | `341` Itaú (`NATURAL`), `6341` Itaú Empresas (`LEGAL`) | [participant institutions](https://docs.klavi.ai/connect/participant-institutions) |
| **Openi** | exemplo de conector `Itaú`, `PERSONAL_BANK`, produtos `ACCOUNTS`, `TRANSACTIONS`, `IDENTITY`, `CREDIT_CARDS`, `PAYMENT_DATA`, `LOANS`, `INVESTMENTS` | [listar conectores](https://docs.openi.com.br/docs/openfinance/connectors/list-connectors) |
| **Celcoin** | **não confirmado**: a lista de marcas é dinâmica (`GET /baas/v1/open/itp/participants/brands`) e a página de instituições foi bloqueada por Cloudflare (429) | [listar marcas](https://developers.celcoin.com.br/docs/listar-marcas-no-open-finance) |

Na Pluggy, o objeto de transação traz `paymentData.referenceNumber` ("identificador da
transação fornecido pela instituição") e `paymentData.payer`/`receiver` com nome, documento,
`routingNumberISPB` e agência/conta; nenhum é documentado como `endToEndId`
([transactions](https://docs.pluggy.ai/en/docs/products/transactions)).

Limite importante para o DREX: a API de contas do Open Finance **não expõe `endToEndId`**; o
`transactionId` é definido pela instituição e não segue o formato do Pix
(pesquisa do repo em `docs/research/open-finance-accounts-api.md`;
[diretório, accounts 2.5.1](https://data.directory.openbankingbrasil.org.br/participants)).

---

## 7. Custo e fricção

- **Preço:** o portal não publica preço de API; a página do Pix manda falar com o comercial da
  conta ([página do produto](https://devportal.itau.com.br/baas/catalog/home-product/p/pix/)).
  Um integrador de ERP publica que a tarifa do Pix "será cobrada somente na liquidação" e "varia
  conforme o plano contratado diretamente com o Itaú", com mínimo **R$ 0,01** e máximo
  **R$ 10.000.000,00** por transação
  ([Omie](https://ajuda.omie.com.br/pt-BR/articles/6817569-configurando-a-integracao-com-o-itau-pix-via-api)).
- **Contrato mínimo:** conta PJ no Itaú + liberação comercial por API (protocolo `IT-…`), com
  credencial e certificado **por API**
  ([Vehro](https://www.vehro.com.br/faq/c1091ee6-dfb1-7fed-fae2-c6a705ceb8f2/integrar-o-itau-pela-api-(extrato,-cobranca-e-pix));
  [guia oficial](https://devportal.itau.com.br/baas/__snapshots/guia_de_criacao_de_credencial_e_certificado.desktop.json)).
- **Aprovação manual:** sim. O certificado só é emitido depois da aprovação de um **Owner**
  (representante legal ou delegado) no Bankline; a solicitação vale **7 dias** e, depois de
  aprovada, o certificado tem que ser emitido em **72 horas**
  ([guia oficial](https://devportal.itau.com.br/baas/__snapshots/guia_de_criacao_de_credencial_e_certificado.desktop.json)).
- **Tempo até produção:** token temporário de **7 dias** para emitir o certificado; certificado de
  **365 dias**; relatos de liberação de escopos/acesso em até **2 dias úteis** após a ativação
  ([Tecnospeed](https://atendimento.tecnospeed.com.br/hc/pt-br/articles/27385139166487-341-Ita%C3%BA);
  [Vehro](https://www.vehro.com.br/faq/c1091ee6-dfb1-7fed-fae2-c6a705ceb8f2/integrar-o-itau-pela-api-(extrato,-cobranca-e-pix))).
- **Esforço de implantação (participantes indiretos):** o portal publica estimativas por módulo
  (DICT 80h, portabilidade 160h, QR Code 80h, transacional 80h, MED 160h, conciliação 16h,
  status 8h, RCO 8h, IPM 8h, fraudes 8h)
  ([página do produto](https://devportal.itau.com.br/baas/catalog/home-product/p/pix/)).
- **Sandbox:** existe e é documentado (`/sandboxapi/...`), mas o sandbox do Bolecode/Boleto híbrido
  está indisponível segundo o ACBr
  ([fórum](https://www.projetoacbr.com.br/forum/topic/92306-aten%C3%A7%C3%A3o-descontinua%C3%A7%C3%A3o-do-endpoint-atual-da-api-bolecode-bolecode-pix-do-ita%C3%BA-nova-api-de-boleto-hibrido-dispon%C3%ADvel-para-testes/)).

---

## 8. O que o DREX precisaria para o Itaú

### 8.1 Melhor caminho hoje

- **Conta pessoal:** não há API Pix do Itaú para PF. O caminho real é (a) ingestão do comprovante
  compartilhado (PDF com camada de texto, rótulo `ID da transação`) e/ou (b) Open Finance por um
  agregador (Pluggy/Belvo/Klavi/Openi) para transações. O Open Finance **não** traz `endToEndId`,
  então o E2E só vem do comprovante; a linha do Open Finance serve para valor/data/contraparte e
  conciliação por candidatos.
- **Conta empresa:** a API Pix de recebimentos (`pix_recebimentos/v2`) com webhook por chave e
  `GET /pix` para backfill; para enviados, a listagem de conciliação (`lancamentos_pix` no manual
  antigo, ou a "API Conciliação v1 Externo" citada em 2026) que carrega `codigo_controle_camara` =
  E2E e o contraparte (nome, documento, ISPB). Comprovantes continuam necessários para o que não
  estiver coberto.

### 8.2 Itens de trabalho concretos

1. **Perfil do banco:** `ispb: ["60701190"]`, `segments: {personal, company}`, sem ISPB separado
   para Itaucard/Itaú BBA; manter a regex de E2E do contrato.
2. **Autenticação:** implementar `client_credentials` + mTLS com certificado dinâmico
   (`POST https://sts.itau.com.br/api/oauth/token`, `--cert certificado.crt --key chave.key`),
   enviar `Authorization: Bearer`, `x-itau-apikey` (client_id sem Bearer),
   `x-itau-correlationID` e `x-itau-flowID`; renovar token a cada ~5 min.
3. **Webhook:** expor `POST {webhookUrl}/pix` com mTLS; validar o certificado apresentado pelo
   Itaú no callback e o "certificado webhook" da empresa (o aviso de 2026 mantém os dois
   certificados separados); manter no truststore a cadeia GlobalSign Root R46 + GlobalSign GCC R46
   OV TLS CA 2025 usada nas chamadas ao Itaú; aceitar `{"pix":[…]}`; mapear `endToEndId` → `e2e_id`, `valor`,
   `horario`, `txid`, `chave`, `infoPagador`, `devolucoes[].rtrId`; tolerar `chave` e
   `infoPagador` sempre presentes (o schema do Itaú os exige).
4. **Poller de recebidos:** `GET /pix?inicio=…&fim=…&paginacao.paginaAtual=…&paginacao.itensPorPagina=100`
   com janela curta e cursor; tratar `204`; mapear o mesmo schema do item 3.
5. **Puller de enviados:** `GET /cash_management/v1/lancamentos_pix` (ou o substituto de 2026) com
   `id_conta` = ISPB+agência+conta (25 dígitos), `tipo_operacao=debito`, `data_lancamento` em
   range; mapear `detalhe_pagamento.codigo_controle_camara` → `e2e_id`,
   `favorecido`/`solicitante` (`numero_documento`, `nome`, `codigo_ispb`,
   `nome_instituicao_financeira`) → contraparte, `data`/`valor` → `occurred_at`/`amount`.
   **Antes de codar, confirmar o contrato vigente**, porque o manual é de 2020 e o Itaú migrou a
   conciliação para `itau-ep9-api-conciliacao-v1-externo` em 2026.
6. **Comprovante:** adicionar/confirmar os 3 layouts Itaú no parser com o rótulo `ID da transação`
   (com e sem dois-pontos, valor na mesma linha ou na seguinte), descartar `Autenticação` (40 hex),
   `Controle` (15 dígitos) e `Identificação no comprovante` (TxId); aceitar PDF com texto.
7. **Open Finance:** ingerir `accounts` 2.5.1 (`transactions-current`) apenas como metadado;
   **nunca** derivar `e2e_id` de `transactionId`; usar valor/data/contraparte para casar com o
   comprovante.
8. **Operação de certificados:** job de renovação 30 dias antes do vencimento (validade 365 dias),
   atualização da cadeia GlobalSign e migração de host para `secure.gateway.api.itau` antes de
   **15/09/2026** (e dos demais hosts nas datas do aviso), com rollback para a cadeia antiga durante
   a transição.
9. **Robustez:** tratar `403 AccessDeniedException` do gateway (certificado/escopo), `429` e
   `204`; propagar `x-itau-correlationID` nos logs para suporte.

---

## 9. Unverified

1. **Escopos OAuth reais do Itaú.** O contrato publicado tem `scopes = {}`; não há lista pública de
   `pix.read`/`webhook.write` etc. por produto. A liberação por escopo é relatada por terceiros
   (Vehro), não documentada pelo banco.
2. **Autenticação exata do callback.** mTLS é o que o padrão BCB impõe e o Itaú declara seguir;
   o "certificado webhook da sua empresa" é citado no aviso de 2026, mas **não há página pública**
   explicando como ele é emitido, qual CA o assina, se o Itaú exige IP allowlist na origem do
   recebedor ou se envia algum header token. Não foi possível testar sem credenciais.
3. **Sufixo do callback.** O contrato do Itaú não define `callbacks`; o `{webhookUrl}/pix` é
   inferido do padrão BCB. Não há confirmação documental do Itaú.
4. **Retry/backoff do webhook.** Nada publicado; o padrão deixa o SLA para cada PSP.
5. **Janela máxima e retenção do `GET /pix`.** Nada publicado pelo Itaú; o prazo de 90 dias do
   manual é de **devolução**, não de consulta.
6. **`GET /cash_management/v1/lancamentos_pix` ainda existe?** O manual é de 2020, hospedado por
   terceiro; o Itaú migrou a conciliação para `itau-ep9-api-conciliacao-v1-externo` em 2026.
   Não foi possível abrir a página de detalhe (login).
7. **Campos da "API de Extrato Conta Corrente".** Nenhum contrato público; não se sabe se a linha
   traz E2E, nome, documento e banco do contraparte, nem a profundidade histórica (o único dado
   operacional é "últimos 30 dias" por chamada, de terceiro).
8. **MEI / microempresa.** Não há página do Itaú dizendo se MEI pode contratar a API Pix; a
   liberação é comercial e por CNPJ.
9. **Preço.** Nenhuma tabela pública; só "falar com o comercial" e o relato de tarifa na
   liquidação por plano (Omie). Não é possível afirmar valor.
10. **E-mail de comprovante.** Não foi encontrada página oficial dizendo que o Itaú envia
    comprovante por e-mail; a resposta é `unknown`, não "não envia".
11. **Formato de compartilhamento no app.** A página oficial não nomeia PDF/imagem/texto; os PDFs
    públicos mostram camada de texto, mas o app pode oferecer imagem também.
12. **Celcoin.** A página de instituições foi bloqueada (Cloudflare 429) e a lista é dinâmica; não
    foi possível confirmar o Itaú.
13. **Itaú Cartões / Itaú BBA como emissores Pix.** O diretório OF agrupa as marcas sob o mesmo
    `RegistrationId` 60701190, mas não há uma lista Pix separada por marca; a afirmação "não há
    ISPB separado" vem do diretório + `participants.json`, não de uma página do BCB específica de
    marcas.
14. **Novo host `pix-pj.api.itau.com`.** O ACBr cita `https://pix-pj.api.itau.com/recebimentos-pix/v1`
    para o Bolecode; não há documentação pública de que ele também sirva Pix recebido. O host
    resolve, mas não respondeu às chamadas de teste.
15. **Sandbox do Pix.** O endpoint responde `403` anônimo; não foi possível validar se o sandbox
    aceita os mesmos campos do produção nem se há dados de teste.
