# pixhist e a LGPD — análise jurídica e checklist operacional

**Data de corte:** 2026-12-07. **Objeto:** o pixhist descrito em `docs/CONTRACT.md` (agregação, por CPF/CNPJ, do histórico Pix de todas as contas do mesmo titular, com histórico append-only, exportação para agentes e app Android). **Método:** texto legal e regulamentos da ANPD; guias orientativos da ANPD; leitura do contrato do produto. **Natureza:** análise técnica, não parecer jurídico; pontos marcados como interpretação devem ser confirmados por advogado antes de venda do serviço.

## Resumo executivo

1. **Auto-hospedagem por pessoa natural, para uso exclusivamente particular e não econômico, está fora da LGPD** (art. 4º, I). Não há controlador, operador, base legal, prazo de direito, encarregado, RIPD nem regra de transferência. A exceção é estreita e não acompanha o dado quando ele sai da esfera doméstica.
2. **Serviço hospedado não herda essa exceção.** O provedor é pessoa jurídica (ou pessoa natural em atividade econômica) e trata os dados para prestar serviço; logo, o tratamento do provedor está na LGPD. O titular pode continuar em uso doméstico, mas o provedor precisa de base legal, informação, segurança, atendimento de direitos e resposta a incidentes. Se o titular for empresa, nem ele tem a exceção.
3. **No modo hospedado, o titular é controlador do histórico; o pixhist é operador** do armazenamento/normalização/leitura (art. 5º, VI e VII; art. 39) e **controlador dos tratamentos próprios** (conta, cobrança, logs, analytics, IA, marketing). Essa distinção precisa estar no contrato e na política de privacidade.
4. **Dados financeiros não são “sensíveis” pela lista do art. 5º, II.** Mas o art. 11, §1º atrai o regime de sensível quando a transação revela saúde, religião, política, vida sexual, sindicato etc. — o que é possível em descrições livres e nomes de contrapartes. O serviço deve evitar/redigir esses dados e não usar legítimo interesse para eles.
5. **Bases legais:** para o titular, contrato (art. 7º, V), obrigação legal (II) e legítimo interesse (IX) para segurança; para as contrapartes, legítimo interesse com teste documentado (art. 10), contrato quando houver, obrigação legal setorial, proteção do crédito (X) de forma limitada e exercício regular de direitos (VI). Consentimento em massa de contrapartes é inviável e, para compartilhamento com outros controladores, precisa ser específico (art. 7º, §5º).
6. **Direitos:** arts. 18 e 19; confirmação/acesso simplificado imediato ou declaração completa em 15 dias; pequeno porte tem 15 dias para a declaração simplificada e 30 para a completa; os demais direitos não têm prazo legal específico, mas devem ser atendidos sem custo e imediatamente quando possível. A regulamentação geral de direitos da ANPD ainda não foi publicada.
7. **Retenção/eliminação:** arts. 15 e 16. O “append-only” do contrato conflita com correção, anonimização, bloqueio e eliminação (art. 18, III, IV e VI). É necessário um caminho de redação/tombstone por entrada, além do `DELETE /v1/owner`, com trilha de auditoria e expurgo de backups.
8. **Segurança/incidentes:** arts. 46 a 49; Resolução CD/ANPD nº 15/2024: comunicação à ANPD e ao titular em **3 dias úteis** (6 para pequeno porte), complemento em **20 dias úteis**, registro por **5 anos**. “Dados financeiros” é critério de risco relevante (art. 5º, III), então um vazamento do pixhist tende a ser notificável.
9. **RIPD:** o art. 38 não cria obrigação geral automática; a ANPD pode exigir. A regulamentação está na agenda (item 2) e ainda não foi publicada. Para o modo hospedado, o RIPD é recomendável e, na prática, esperado por causa de dados financeiros, possíveis sensíveis, IA, transferência internacional e escala.
10. **Pequeno porte:** Resolução CD/ANPD nº 2/2022; registro simplificado, encarregado facultativo, política de segurança simplificada, prazos em dobro e 15 dias para declaração simplificada — mas **quem faz tratamento de alto risco não se beneficia** (art. 3º, I).
11. **Transferência internacional:** art. 33 da LGPD; Resolução CD/ANPD nº 19/2024; cláusulas-padrão obrigatórias desde **23/08/2025**; a UE foi reconhecida como adequada pela Resolução CD/ANPD nº 32/2026; não há adequação dos EUA. Acesso remoto conta como transferência (art. 3º, III). O controlador deve publicar documento sobre a transferência (art. 17, §2º).
12. **Decisões automatizadas:** art. 20; não há regulamento final. A ANPD fez tomada de subsídios (06/11/2024 a 24/01/2025) e publicou a Nota Técnica nº 12/2025. O pixhist não decide por padrão; se adicionar score/categorização/flag com efeito sobre interesses, precisa de revisão, critérios e contestação.

---

## 1. A exceção doméstica do art. 4º, I

### 1.1 O texto e os três requisitos

O art. 4º, I, da LGPD exclui do âmbito da lei o tratamento “realizado por pessoa natural para fins exclusivamente particulares e não econômicos” ([LGPD, art. 4º, I](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)). São três requisitos cumulativos:

1. **Pessoa natural** — a exceção não vale para pessoa jurídica, nem para ente despersonalizado.
2. **Fins exclusivamente particulares** — não pode haver finalidade profissional, comercial, institucional, jornalística, acadêmica, política ou de serviço a terceiros. “Exclusivamente” é interpretado de forma estrita.
3. **Não econômicos** — não pode haver cobrança, monetização, publicidade, venda de dados, vantagem econômica direta ou indireta.

A ANPD confirma a leitura: a LGPD não se aplica ao tratamento por pessoa natural para fins exclusivamente particulares e não econômicos, mas **incide** quando o tratamento não for exclusivamente particular ou tiver finalidade econômica ([Guia ANPD — fins acadêmicos, p. 33](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/web-guia-anpd-tratamento-de-dados-para-fins-academicos.pdf/@@download/file)). O Regulamento de pequeno porte repete a exclusão: não se aplica ao tratamento por pessoa natural para fins exclusivamente particulares e não econômicos, nem às demais hipóteses do art. 4º ([Res. CD/ANPD nº 2/2022, art. 1º, parágrafo único](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-2-de-27-de-janeiro-de-2022)).

### 1.2 Quando a exceção cai

A exceção deixa de cobrir o tratamento, entre outras hipóteses, quando a pessoa natural:

- usa o histórico na **atividade profissional ou empresarial** (MEI, freelancer, loja, consultoria, aluguel, prestação de serviço, emissão de nota fiscal, controle de clientes ou fornecedores);
- **cobra** pelo serviço ou pelo acesso, aceita patrocínio/publicidade, vende ou licencia dados, ou usa o histórico para obter vantagem econômica;
- **publica** o histórico ou o compartilha com o público, com uma comunidade aberta, com um site, com uma rede social ou com terceiros fora do círculo privado;
- **presta o serviço a terceiros**, ainda que de graça (parentes, amigos, clientes): a finalidade deixa de ser “exclusivamente particular”;
- trata os dados para **decidir sobre terceiros** (crédito, cobrança, seleção, reputação, exclusão de cliente);
- usa os dados para **pesquisa, jornalismo ou outra finalidade** que não seja exclusivamente particular (essas finalidades podem ter outra exceção do art. 4º, mas não a doméstica);
- mantém o histórico de forma **sistemática e profissional**, ainda que para uso próprio, se a finalidade for econômica.

O Guia da ANPD sobre legítimo interesse reforça que o controlador deve demonstrar finalidade legítima, necessidade e balanceamento; a exceção doméstica não serve de atalho para um tratamento que, pela forma ou pelo contexto, é empresarial ([Guia ANPD — Legítimo Interesse](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia_orientativo_hipoteses_legais_tratamento_de_dados_pessoais_legitimo_interesse)).

### 1.3 Serviço hospedado: quem perde a exceção

**O provedor nunca tem a exceção.** A exceção é do tratamento realizado por pessoa natural, para fins exclusivamente particulares e não econômicos. Um serviço hospedado é prestado por pessoa jurídica — ou por pessoa natural em atividade econômica — e trata os dados para entregar o serviço. Ainda que o serviço seja gratuito, ele tem finalidade econômica (custo, operação, eventual monetização); logo, o tratamento do provedor está na LGPD. O provedor precisa de base legal, informação, segurança, atendimento de direitos, resposta a incidentes e, se aplicável, transferência internacional.

**O titular pode continuar doméstico, mas isso não blinda o provedor.** Se a pessoa natural usa o serviço apenas para o próprio orçamento, sem fim profissional, sem publicação e sem monetização, a finalidade dela pode continuar “exclusivamente particular”. Isso não torna o provedor um agente fora da LGPD: o provedor trata os mesmos dados por conta própria e responde por isso. Na prática, o provedor deve tratar o titular como controlador (ou, no mínimo, como titular dos dados) e a si mesmo como operador do histórico e controlador dos tratamentos próprios. A exceção do titular não é transferível e não deve ser usada como argumento de marketing (“LGPD não se aplica ao pixhist”).

**Se o titular for pessoa jurídica, não há exceção para ninguém.** O art. 4º, I, exige pessoa natural; uma empresa que agrega o próprio histórico Pix é controladora e responde integralmente (com as flexibilizações de pequeno porte, se elegível).

**Hospedagem para terceiros.** Uma pessoa natural que hospeda o pixhist para parentes, amigos ou clientes — ainda que sem cobrar — não está em “fins exclusivamente particulares”: ela presta um serviço a terceiros. A LGPD se aplica; ela pode ser controladora ou operadora e, se preencher os requisitos, agente de pequeno porte ([Res. 2/2022, art. 2º, I](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-2-de-27-de-janeiro-de-2022)).

**O que a exceção não afasta.** Mesmo fora da LGPD, continuam aplicáveis a proteção constitucional da privacidade e da honra de terceiros (CF, art. 5º, X) e a responsabilidade civil por dano moral/material (CC, arts. 186 e 927). Vazar ou publicar o histórico de contrapartes pode gerar dano mesmo sem LGPD. O pixhist deve dizer isso ao usuário auto-hospedado.

### 1.4 Consequências práticas para o pixhist

- **Auto-hospedado, uso doméstico:** o produto pode ser vendido como “ferramenta pessoal”, mas o README deve explicar que a exceção é só para uso exclusivamente particular e não econômico, e que o usuário que usar para negócio entra na LGPD.
- **Auto-hospedado, uso profissional:** o titular é controlador; o produto deve oferecer os meios mínimos (registro, canal, retenção, segurança, atendimento de direitos), ainda que simplificados por pequeno porte.
- **Hospedado:** o provedor é agente de tratamento; o produto precisa de política de privacidade, DPA, encarregado/canal, ROPA, segurança, incidentes, transferência e RIPD. Não pode dizer que “como o dado é do titular, a LGPD não se aplica”.

---

## 2. Papéis: controlador e operador

### 2.1 Definições e consequências

A LGPD define controlador como “pessoa natural ou jurídica, de direito público ou privado, a quem competem as decisões referentes ao tratamento de dados pessoais” e operador como quem “realiza o tratamento de dados pessoais em nome do controlador” ([LGPD, art. 5º, VI e VII](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)). O operador deve seguir as instruções do controlador; se descumprir a legislação ou as instruções lícitas, equipara-se ao controlador para fins de responsabilidade ([LGPD, art. 39 e art. 42, §1º, I](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)).

O Guia de Agentes da ANPD esclarece que o papel é definido **por operação**: a mesma organização pode ser controladora em uma operação e operadora em outra; pessoas naturais podem ser controladoras quando decidem os elementos essenciais; o operador deve ser entidade distinta do controlador e atua conforme os interesses deste ([Guia ANPD — Agentes de Tratamento e Encarregado](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia-orientativo-para-definicoes-dos-agentes-de-tratamento-de-dados-pessoais-e-do-encarregado)). O guia também registra que os direitos dos titulares são, em regra, exercidos contra o controlador, e que o operador deve auxiliar.

### 2.2 (a) Auto-hospedagem pelo titular

| Situação | Quem é controlador | Quem é operador | Observação |
|---|---|---|---|
| Pessoa natural, uso exclusivamente particular e não econômico | Ninguém, para a LGPD (art. 4º, I) | Ninguém | Fora do escopo; restam CF/CC e segurança da informação |
| Pessoa natural, uso profissional/MEI | O titular | Provedor de VPS/suporte, se tratar dados em nome dele | Pequeno porte possível |
| Pessoa jurídica | A empresa titular | Provedor de VPS/suporte; contador/assessor com acesso | DPA com infraestrutura; confidencialidade |
| Software self-hosted puro, sem acesso remoto do fornecedor | O titular | O fornecedor **não** é operador | O fornecedor não trata dados em nome do titular |
| Fornecedor com suporte remoto/telemetria | O titular (para o histórico) | O fornecedor, na parte em que acessa/coleta | Telemetria própria pode ser controle do fornecedor; avisar e permitir desligar |

O ponto central: **instalar o software não torna o fornecedor operador**. Só há operador quando alguém trata dados em nome do controlador. Se o fornecedor não acessa o banco, não recebe telemetria e não faz suporte com acesso, ele não é agente de tratamento do histórico. Se oferece “managed hosting”, suporte com acesso remoto ou telemetria, passa a ser operador (no que acessa) ou controlador (no que decide coletar), e precisa de contrato/aviso.

### 2.3 (b) pixhist hospedado

| Operação | Titular (owner) | Provedor pixhist | Base/observação |
|---|---|---|---|
| Ingestão, normalização, dedupe, armazenamento | Controlador | Operador | Art. 5º, VI/VII; art. 39; DPA |
| Leitura, log, summary, exportação | Controlador | Operador | DPA; auditoria de acesso |
| Conta, cobrança, suporte | Controlador dos próprios dados | Controlador dos próprios fins | Base própria; transparência |
| Logs de segurança e antifraude | Controlador (se para o serviço) | Controlador (se para si) | Legítimo interesse/obrigação; minimização |
| Analytics, melhoria de produto | Controlador (se autorizado) | Controlador (se decide) | Consentimento ou legítimo interesse; não usar contrapartes sem base |
| Treinamento de modelo/IA | Controlador (se autorizado) | Controlador (se decide) | Consentimento específico; art. 7º, §5º; transferência |
| Transferência internacional | Controlador | Operador (auxilia) ou controlador (se decide) | Res. 19/2024; cláusulas; documento |
| Incidente | Controlador (comunica ANPD/titular) | Operador (informa o controlador) ou controlador (seus dados) | Res. 15/2024 |

**Titular = controlador.** Ele decide o que ingerir, de quais contas, por quanto tempo guardar, com quem compartilhar (inclusive agentes de IA) e para quê. O pixhist hospedado não decide essas finalidades; por isso é operador do histórico.

**Provedor = operador do histórico e controlador dos próprios fins.** Conta, cobrança, segurança, logs, suporte, analytics, marketing e treinamento de IA são tratamentos do provedor, para finalidades próprias. Para esses, ele precisa de base legal própria, informação e opt-out quando cabível. Não pode usar os dados dos titulares ou das contrapartes para treinar modelo, vender relatórios ou fazer publicidade sem base e sem transparência.

**Controladoria conjunta.** Se o provedor decide elementos essenciais junto com o titular — por exemplo, retenção mínima obrigatória, compartilhamento com parceiros, uso dos dados em produto próprio —, pode haver controladoria conjunta naquela operação. A ANPD reconhece a figura e manda analisar caso a caso ([Guia ANPD — Agentes](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia-orientativo-para-definicoes-dos-agentes-de-tratamento-de-dados-pessoais-e-do-encarregado)). O contrato deve dizer quem decide o quê.

**Encarregado.** O controlador deve indicar encarregado (art. 41). O operador pode indicar facultativamente ([Res. 18/2024, art. 6º](https://www.in.gov.br/en/web/dou/-/resolucao-cd/anpd-n-18-de-16-de-julho-de-2024-572632074)). O pixhist hospedado, como controlador dos próprios fins, precisa de encarregado, salvo se for pequeno porte ([Res. 2/2022, art. 11](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-2-de-27-de-janeiro-de-2022)). O encarregado pode ser pessoa natural interna ou externa, ou pessoa jurídica; a identidade e o contato devem ser públicos ([Res. 18/2024, arts. 8º, 9º e 12](https://www.in.gov.br/en/web/dou/-/resolucao-cd/anpd-n-18-de-16-de-julho-de-2024-572632074)).

**DPA.** O contrato entre titular e provedor deve cobrir: instruções documentadas, confidencialidade, segurança, suboperadores, notificação de incidentes, apoio a direitos, eliminação/devolução, auditoria, transferência internacional e responsabilidade. Sem DPA, o provedor fica sem instruções e o titular sem controle.

### 2.4 Zonas cinzentas

- **Serviço “grátis” monetizado por dados:** o provedor é controlador da monetização; consentimento ou outra base; não basta ser operador.
- **IA que decide:** se o pixhist atribui score, categoria de risco, limite ou recomendação com efeito sobre o titular, o provedor é controlador dessa decisão (art. 20).
- **Suporte com acesso:** operador naquele acesso; precisa de confidencialidade, registro e menor privilégio.
- **Telemetria/crash report:** se inclui dados pessoais, o fornecedor é controlador ou operador conforme o caso; o padrão deve ser desligado e sem PII.
- **Open Finance:** o consentimento dado no banco é específico para a finalidade e o participante; não se presume que ele cubra exportação para IA ou uso pelo pixhist. O produto deve pedir consentimento separado quando a finalidade for outra.

---

## 3. Bases legais

### 3.1 Dados do titular

**Auto-hospedado doméstico:** fora da LGPD; não é preciso base legal. **Auto-hospedado profissional ou hospedado:** o titular é controlador (ou o provedor, para os próprios fins), e cada operação precisa de uma base do art. 7º (ou do art. 11, se sensível).

- **Contrato (art. 7º, V):** base natural para o serviço hospedado — armazenar, normalizar, exibir e exportar o histórico é necessário para entregar o serviço contratado. Também serve para o titular empresarial que usa o pixhist para gerir recebíveis e obrigações.
- **Obrigação legal ou regulatória (art. 7º, II):** fiscal, contábil, consumerista, antifraude, AML/KYC quando o titular for entidade regulada, cumprimento de ordem judicial. Não é base genérica para guardar tudo.
- **Legítimo interesse (art. 7º, IX):** segurança, prevenção a fraude, melhoria do serviço, desde que o teste de balanceamento seja documentado e não prevaleçam direitos do titular. Para o titular, o contrato costuma ser base mais adequada; o legítimo interesse fica para segurança e finalidades acessórias.
- **Consentimento (art. 7º, I):** para finalidades opcionais e específicas — marketing, uso em treinamento de IA, compartilhamento com parceiros. Não deve ser bundlado com o serviço essencial; é revogável (art. 8º, §5º) e o ônus da prova é do controlador (art. 8º, §2º).
- **Proteção do crédito (art. 7º, X):** limitada a quem está protegendo crédito; ver 3.6.

### 3.2 Dados das contrapartes

O pixhist armazena nome, CPF/CNPJ (mascarado ou completo), chave Pix (telefone, e-mail, aleatória), banco, valor, data e descrição livre de terceiros. Esses terceiros não são clientes do pixhist e, muitas vezes, não têm relação contratual com o titular. As bases possíveis:

**Consentimento (art. 7º, I).** Em massa, é inviável: o titular não tem contato com todas as contrapartes, não há como provar consentimento e a autorização genérica é nula (art. 8º, §4º). Serve para casos pontuais e para finalidades específicas — por exemplo, publicar o histórico com autorização, ou usar dados em treinamento de IA. Para compartilhamento com outro controlador, a LGPD exige consentimento específico, salvo outra base (art. 7º, §5º).

**Contrato (art. 7º, V).** Funciona quando a contraparte é cliente, fornecedor ou prestador com contrato com o titular (venda, serviço, locação). É fraco para transferências entre amigos/familiares, em que não há contrato entre as partes; o contrato de conta bancária é com o banco, não com o destinatário do Pix. Para o titular empresarial, é a base mais natural para os dados necessários à execução e à cobrança.

**Legítimo interesse (art. 7º, IX).** É a base mais realista para o histórico pessoal e para as contrapartes sem contrato. Exige finalidade legítima, necessidade, balanceamento e salvaguardas (art. 10). O Guia da ANPD estrutura o teste em três fases: **(i) finalidade; (ii) necessidade; (iii) balanceamento e salvaguardas**; o teste deve ser documentado, e se o resultado for inconclusivo ou se não houver salvaguardas adequadas, deve-se adotar outra base ([Guia ANPD — Legítimo Interesse](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia_orientativo_hipoteses_legais_tratamento_de_dados_pessoais_legitimo_interesse)). O guia também exige transparência, canal para o titular se opor e registro da justificativa.

**Proteção do crédito (art. 7º, X).** Só para proteger crédito, inclusive na forma da legislação pertinente. Não é base geral para todo Pix recebido: um Pix é pagamento, não crédito. Pode fazer sentido para o titular credor que precisa cobrar, negativar ou defender-se de fraude/chargeback, e ainda assim de forma limitada e documentada. Não cobre dados sensíveis.

**Obrigação legal (art. 7º, II).** Fiscal, contábil, AML/KYC quando o titular for pessoa obrigada, ordem judicial. Não autoriza guardar nome/CPF/chave de todas as contrapartes “por precaução”.

**Exercício regular de direitos (art. 7º, VI).** Para prova em processo judicial, administrativo ou arbitral. Justifica reter registros específicos, não o arquivo inteiro indefinidamente.

**Prevenção à fraude e segurança (art. 11, II, “g”).** Para dados que revelem sensibilidade, é uma das hipóteses do art. 11; para dados comuns, o legítimo interesse já cobre. O Guia da ANPD diz que o teste de balanceamento também se aplica a essa hipótese ([Guia ANPD — Legítimo Interesse](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia_orientativo_hipoteses_legais_tratamento_de_dados_pessoais_legitimo_interesse)).

**Dados manifestamente públicos (art. 7º, §§3º e 4º).** CPF não é dado manifestamente público; CNPJ e nome empresarial podem ser públicos, mas a transação, o valor e a chave não são. A dispensa de consentimento para dados públicos não afasta princípios e direitos.

### 3.3 Teste de balanceamento para as contrapartes

Uma aplicação defensável ao pixhist:

1. **Finalidade:** permitir que o titular entenda, concilie e comprove seu próprio histórico financeiro; prevenir fraude; cumprir obrigações fiscais; exercer direitos. Não é finalidade legítima: vender relatórios, treinar modelo de terceiro, fazer marketing para a contraparte, enriquecer perfil de crédito sem base.
2. **Necessidade:** guardar o mínimo — `e2e_id`, valor, data, direção, banco; mascarar CPF/CNPJ; truncar/hash de chave; descrição opcional; `raw` opcional e de curta duração. Não guardar endereço, agência/conta completa ou dados de cartão se não forem necessários.
3. **Balanceamento:** a contraparte sabe que o Pix é registrado pelos bancos, mas não espera que o destinatário monte um banco de dados vitalício e o compartilhe com um agente de IA. O risco aumenta com: histórico longo, dados completos, descrição livre, chave telefone/e-mail, compartilhamento, IA, vazamento. Mitigações: criptografia, acesso restrito, retenção curta, mascaramento, transparência, opt-out, proibição de venda/treinamento, RIPD.
4. **Salvaguardas:** política de privacidade, canal de direitos, registro do teste, revisão periódica, auditoria, contrato com operadores, treinamento, resposta a incidentes. Se o teste não fechar, usar outra base (contrato/obrigação legal) ou reduzir o tratamento.

**Conclusão (interpretação):** o legítimo interesse é defensável para o núcleo do histórico financeiro pessoal, com minimização e salvaguardas; é frágil para dados completos, descrições livres, compartilhamento amplo, publicidade e treinamento de IA. Nesses casos, consentimento específico ou outra base é necessário.

### 3.4 Matriz de bases

| Dado | Exemplos | Base principal | Observações |
|---|---|---|---|
| Titular (owner) no serviço | CPF/CNPJ, nome, contas, tokens | Contrato (V); obrigação legal (II); legítimo interesse (IX) para segurança | Consentimento só para opcionais |
| Contraparte com contrato | cliente, fornecedor, locatário | Contrato (V) | Dados necessários à execução/cobrança |
| Contraparte sem contrato | amigo, familiar, desconhecido | Legítimo interesse (IX) com teste | Minimização e salvaguardas |
| Cobrança/crédito | devedor, chargeback | Proteção do crédito (X) | Limitado; não é base geral |
| Obrigação setorial | fiscal, contábil, AML/KYC | Obrigação legal (II) | Depende do regime do titular |
| Processo | disputa, execução | Exercício regular de direitos (VI) | Reter o específico, não tudo |
| Sensível revelado | “consulta médica”, igreja, partido, sindicato | Art. 11 (consentimento específico ou II, “a”–“g”) | Sem legítimo interesse |
| Criança/adolescente | contraparte menor | Art. 14 | Melhor interesse; consentimento parental quando criança |
| Público | CNPJ, nome empresarial | Art. 7º, §§3º–4º | CPF e transação não são públicos |

### 3.5 Consentimento: quando faz sentido

- **Marketing, newsletter, produtos opcionais:** consentimento separado, granular, revogável.
- **Treinamento de IA/modelo:** consentimento específico e destacado, com informação sobre o que será treinado, por quem, onde e por quanto tempo; alternativa de usar o serviço sem isso.
- **Compartilhamento com parceiros/agentes de IA:** consentimento específico para o compartilhamento (art. 7º, §5º), além do mecanismo de transferência internacional.
- **Publicação do histórico:** consentimento do titular e, idealmente, base/avaliação para as contrapartes; publicar dados de terceiros é alto risco.
- **Nunca:** consentimento genérico, bundlado, como condição para o serviço essencial sem informar (art. 9º, §3º), ou obtido por vício (art. 8º, §3º).

---

## 4. Dados financeiros são “sensíveis”?

### 4.1 A lista do art. 5º, II é taxativa

A LGPD define dado sensível como dado sobre origem racial ou étnica, convicção religiosa, opinião política, filiação a sindicato ou a organização de caráter religioso, filosófico ou político, dado referente à saúde ou à vida sexual, dado genético ou biométrico, quando vinculado a pessoa natural ([LGPD, art. 5º, II](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)). **Dado financeiro — saldo, valor, banco, CPF, chave Pix, histórico de transações — não está na lista.** Portanto, não é sensível por si só.

A própria ANPD trata “dados financeiros” como categoria distinta de “dados pessoais sensíveis” ao definir os critérios de risco relevante para comunicação de incidente ([Res. 15/2024, art. 5º, I e III](https://www.in.gov.br/en/web/dou/-/resolucao-cd/anpd-n-15-de-24-de-abril-de-2024-556243024)). Isso confirma a leitura: financeiro ≠ sensível pela lista legal, mas é categoria de risco.

**Cuidado com “mascarado”:** CPF/CNPJ mascarado continua sendo dado pessoal quando, combinado com nome, banco, valor, data ou chave, permite identificar a pessoa ([LGPD, art. 5º, I](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)). Mascarar reduz o risco e é boa prática de minimização, mas **não é anonimização** e não retira o dado do escopo da LGPD. O mesmo vale para chave Pix truncada/hash: se ainda permitir reidentificação por correlação, é dado pessoal.

### 4.2 O art. 11, §1º amplia o regime

O art. 11, §1º, manda aplicar o regime de dados sensíveis a **qualquer tratamento que revele** dados pessoais sensíveis e possa causar dano ao titular. Exemplos no pixhist:

- descrição “consulta médica”, “terapia”, “remédio”, “exame” → saúde;
- pagamento a igreja, templo, partido, sindicato, associação religiosa/filosófica/política → convicção/opinião/filiação;
- contraparte cujo nome ou chave revela religião, saúde, vida sexual, origem étnica;
- valores e padrões que, combinados, revelam saúde ou vida sexual;
- biometria, se o app armazenar impressão digital/rosto (não deve; a autenticação local do Android fica no keystore do sistema).

Nesses casos, o tratamento precisa de base do art. 11 — consentimento específico e destacado (I) ou uma das hipóteses do inciso II — e **não pode** se apoiar no legítimo interesse do art. 7º, IX. A consequência prática: evitar descrições livres, não analisar texto livre, permitir redação, criptografar, restringir acesso, incluir no RIPD e tratar o incidente como provável risco relevante.

### 4.3 Consequências para o pixhist

- **Não rotular o produto como “dados sensíveis”** por causa de valores; isso seria impreciso.
- **Não ignorar a sensibilidade revelada**: a descrição livre e o nome da contraparte são a principal fonte de risco. O produto deve avisar o usuário, permitir apagar/redigir a descrição e não usar esse campo para analytics/IA sem base do art. 11.
- **Crianças e adolescentes:** se a contraparte for menor, o art. 14 exige melhor interesse e, para criança, consentimento parental. O pixhist não deve ser direcionado a menores; se detectar, restringir.
- **Biometria:** se o app usar biometria, deixar claro que a verificação é local e que o template não é enviado ao servidor; se for enviado, é dado sensível e precisa de base do art. 11.

---

## 5. Direitos dos titulares e prazos

### 5.1 Catálogo e o que o contrato já oferece

| Direito (art. 18) | O que significa | O que o pixhist tem hoje | Lacuna |
|---|---|---|---|
| I — confirmação | Saber se há tratamento | `GET /v1/owner`, `GET /v1/pix`, `GET /v1/export` | Para contraparte, não há canal |
| II — acesso | Obter os dados | `GET /v1/pix/{id}`, `GET /v1/export`, `GET /v1/log` | idem |
| III — correção | Corrigir dado incompleto, inexato ou desatualizado | `merged` só preenche campos nulos; não corrige valor/nome | Sem endpoint de correção/redação; conflito com append-only |
| IV — anonimização, bloqueio ou eliminação | Remover excesso/desconformidade | Só `DELETE /v1/owner` | Sem por entrada; sem bloqueio; sem anonimização |
| V — portabilidade | Levar dados a outro fornecedor | `GET /v1/export` em `jsonl`, `csv`, `json`, `sqlite` | Bom; ANPD ainda não regulamentou formato |
| VI — eliminação de dados com consentimento | Apagar o que se baseia em consentimento | `DELETE /v1/owner` | Sem fluxo por consentimento |
| VII — informação sobre compartilhamento | Saber com quem houve uso compartilhado | `/v1/agent` é manifesto técnico | Sem política de privacidade/lista de subprocessadores |
| VIII — informação sobre não consentir | Saber a consequência de negar | — | Sem fluxo de consentimento |
| IX — revogação | Retirar consentimento | — | Sem fluxo de consentimento |
| §2º — oposição | Opor-se a tratamento sem consentimento | — | Sem opt-out para legítimo interesse |
| Art. 20 — revisão de decisão automatizada | Revisão de decisão unicamente automatizada | — | Sem fluxo; só se houver decisão |
| Art. 18, §6º — notificação a destinatários | Avisar quem recebeu correção/eliminação | — | Sem registro de destinatários |
| Art. 21 — não uso em prejuízo | Dados de exercício de direitos não podem prejudicar | — | Política |

### 5.2 Prazos

- **Confirmação/acesso simplificado:** imediatamente ([LGPD, art. 19, I](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)).
- **Declaração clara e completa:** até **15 dias** da requisição ([LGPD, art. 19, II](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)).
- **Pequeno porte:** pode fornecer a declaração simplificada em até **15 dias** ([Res. 2/2022, art. 15](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-2-de-27-de-janeiro-de-2022)) e tem **prazo em dobro** para a declaração completa (30 dias) e para os prazos dos arts. 18, §§3º e 5º ([Res. 2/2022, art. 14, I e III](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-2-de-27-de-janeiro-de-2022)).
- **Demais direitos (correção, eliminação, oposição etc.):** a LGPD não fixa prazo específico; manda atender sem custo e, se não for possível de imediato, responder com as razões de fato ou de direito ([LGPD, art. 18, §§3º a 5º](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)). A regulamentação geral de direitos está na agenda da ANPD (item 1) e ainda não foi publicada ([Balanço da Agenda Regulatória 2025–2026, 1º sem/2026](https://www.gov.br/anpd/pt-br/assuntos/regulacao/agenda-regulatoria-1/agenda-regulatoria-2025-2026/balanco-agenda-regulatoria-2025-2026-01-2026.pdf/@@display-file/file)). Na prática, adote 15 dias como prazo interno e responda imediatamente quando possível.
- **Cópia das cláusulas-padrão de transferência:** 15 dias ([Res. 19/2024, art. 17, §1º](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-19-de-23-de-agosto-de-2024)).
- **Direitos nas cláusulas-padrão:** 15 dias ([Anexo II, cláusula 15.3](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-19-de-23-de-agosto-de-2024)).

### 5.3 Como atender contrapartes

O titular é o controlador; o pixhist hospedado é operador. A contraparte pode pedir acesso/correção/eliminação ao titular (e reclamar à ANPD). O pixhist deve:

- oferecer um **canal de privacidade** (e-mail/formulário) que encaminhe a solicitação ao titular e registre o atendimento;
- **auxiliar** o titular a localizar as entradas da contraparte (`counterparty_document`, `q`, `counterparty_key`);
- permitir **redigir** nome/documento/chave/descrição sem apagar o núcleo financeiro, quando o titular não tiver base para manter aquele dado;
- **não revelar** ao solicitante dados de outras pessoas ou do titular;
- registrar a solicitação, a decisão e a resposta, para prestação de contas (art. 6º, X).

**Lacuna atual:** o contrato não tem canal de privacidade, política, fluxo de requisição, correção ou redação por entrada. Para o modo hospedado, isso é um bloqueio de conformidade.

---

## 6. Retenção e eliminação

### 6.1 Regra geral

O tratamento termina quando a finalidade foi alcançada, o período acabou, o titular revogou o consentimento ou a ANPD determinou ([LGPD, art. 15](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)). Depois, os dados devem ser eliminados, admitida a conservação para: obrigação legal/regulatória; estudo por órgão de pesquisa; transferência a terceiro nos limites da lei; ou uso exclusivo do controlador, vedado acesso por terceiro e com dados anonimizados ([LGPD, art. 16](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)).

### 6.2 Retenção setorial

O prazo do pixhist não é um número único. Depende do regime do titular:

- **Fiscal/contábil:** o titular (pessoa física ou jurídica) pode ter obrigação de guardar documentos por prazo próprio. O pixhist deve permitir que o titular configure a retenção e exporte antes de apagar; não deve inventar um prazo nem prometer “apagamos tudo em 30 dias” se o titular precisa do registro.
- **Consumidor/civil:** prazos de reparação e defesa podem justificar retenção de registros específicos; documentar.
- **AML/KYC:** se o titular for entidade obrigada, a lei setorial pode exigir guarda de registros; verificar com o jurídico do titular.
- **Incidentes:** o registro do incidente deve ser mantido por **5 anos** ([Res. 15/2024, art. 10](https://www.in.gov.br/en/web/dou/-/resolucao-cd/anpd-n-15-de-24-de-abril-de-2024-556243024)).

**Não confirmado:** não verifiquei, nesta pesquisa, os prazos exatos do CTN, do Código Civil ou de normas setoriais; o desenho deve usar “prazo definido pelo titular com base na obrigação aplicável”, não um número fixo sem fonte.

### 6.3 O conflito com o “append-only”

O contrato diz que o histórico é append-only e que a única exclusão é apagar o titular inteiro (`docs/CONTRACT.md`, “What it is” e `DELETE /v1/owner`). Isso conflita com:

- **correção** (art. 18, III): se o nome/valor/documento veio errado, o `merged` não corrige; ele só preenche nulos;
- **anonimização/bloqueio/eliminação** (art. 18, IV): não há operação por entrada;
- **eliminação de dados com consentimento** (art. 18, VI): não há fluxo;
- **pedido de contraparte**: o titular pode precisar remover nome/CPF/chave de uma entrada sem apagar o registro financeiro.

**Solução recomendada:** manter o núcleo financeiro (`e2e_id`, `account_id`, `amount_cents`, `occurred_at`, `direction`, `kind`, `refund_of`) e criar uma operação de **redação/tombstone** para os campos de contraparte (`counterparty.name`, `counterparty.document`, `counterparty.key`, `description`, `raw`), com `redacted_at`, `redaction_reason`, `redacted_by` e trilha de auditoria. A entrada continua existindo para conciliação/fisco, mas deixa de expor o terceiro. O export deve mostrar a redação (ou omitir o campo), nunca reintroduzir o dado apagado.

### 6.4 Backups, logs e exportações

- **Backups:** criptografados; expurgo dentro de SLA definido (ex.: 30 dias); testar restauração; não manter backup eterno “por segurança”.
- **Logs:** não registrar tokens, CPF completo, chave, descrição ou corpo de requisição; retenção curta (ex.: 6–12 meses, conforme necessidade de segurança); acesso restrito.
- **Exportações:** são cópias fora do controle do serviço. O pixhist deve avisar, usar token de leitura com escopo/expiração, auditar e incluir aviso de uso; não pode prometer apagar o que o titular já baixou.
- **Agentes de IA:** se o histórico for enviado a um agente, a retenção é do agente; o contrato deve proibir treinamento/retenção além da finalidade e prever devolução/eliminação.

---

## 7. Segurança e incidentes

### 7.1 Deveres dos arts. 46 a 49

- **Art. 46:** medidas técnicas e administrativas aptas a proteger contra acesso não autorizado e destruição, perda, alteração, comunicação ou tratamento inadequado; **privacy by design** desde a concepção ([LGPD, art. 46, §§1º e 2º](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)).
- **Art. 47:** todos os que intervêm no tratamento — inclusive operadores e suboperadores — devem garantir a segurança, mesmo após o término.
- **Art. 48:** o controlador deve comunicar à ANPD e ao titular o incidente que possa acarretar risco ou dano relevante; a comunicação deve ter o conteúdo mínimo do §1º; o §3º manda considerar, na gravidade, a comprovação de medidas que tornem os dados ininteligíveis (criptografia).
- **Art. 49:** os sistemas devem ser estruturados para atender aos requisitos de segurança, boas práticas e princípios.
- **Responsabilidade:** quem deixa de adotar as medidas do art. 46 e causa dano responde ([LGPD, art. 44, parágrafo único](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)); o operador que descumpre instruções se equipara ao controlador (art. 42, §1º, I).
- **Sanções:** advertência, multa de até 2% do faturamento da pessoa jurídica no Brasil (excluídos tributos), limitada a R$ 50 milhões por infração, multa diária, publicização, bloqueio, eliminação, suspensão e proibição parcial/total ([LGPD, art. 52](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)). A dosimetria está na Resolução CD/ANPD nº 4/2023 ([DOU](https://www.in.gov.br/en/web/dou/-/resolucao-cd/anpd-n-4-de-24-de-fevereiro-de-2023-466146077)).

A ANPD tem um guia específico de segurança para agentes de pequeno porte, com checklist e modelo de ROPA ([Guia de Segurança para ATPP](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia-orientativo-sobre-seguranca-da-informacao-para-agentes-de-tratamento-de-pequeno-porte)). A regulamentação de padrões técnicos mínimos está na agenda (item 5) e ainda não foi publicada ([Balanço 2025–2026, 1º sem/2026](https://www.gov.br/anpd/pt-br/assuntos/regulacao/agenda-regulatoria-1/agenda-regulatoria-2025-2026/balanco-agenda-regulatoria-2025-2026-01-2026.pdf/@@display-file/file)).

### 7.2 Incidentes: Resolução CD/ANPD nº 15/2024

A norma vigente é a **Resolução CD/ANPD nº 15, de 24 de abril de 2024** ([DOU](https://www.in.gov.br/en/web/dou/-/resolucao-cd/anpd-n-15-de-24-de-abril-de-2024-556243024)). Pontos:

- **Critério:** incidente que possa afetar significativamente interesses e direitos fundamentais e envolva, cumulativamente, pelo menos um de: dados sensíveis; dados de crianças/adolescentes/idosos; **dados financeiros**; dados de autenticação; dados protegidos por sigilo legal/judicial/profissional; dados em larga escala ([Res. 15/2024, art. 5º](https://www.in.gov.br/en/web/dou/-/resolucao-cd/anpd-n-15-de-24-de-abril-de-2024-556243024)).
- **Prazo ANPD:** **3 dias úteis** contados do conhecimento de que o incidente afetou dados pessoais; prazo específico de lei setorial prevalece ([Res. 15/2024, art. 6º](https://www.in.gov.br/en/web/dou/-/resolucao-cd/anpd-n-15-de-24-de-abril-de-2024-556243024); [FAQ ANPD](https://www.gov.br/anpd/pt-br/assuntos/comunicacao-de-incidentes-de-seguranca-cis)).
- **Prazo titular:** **3 dias úteis** do conhecimento, com linguagem simples, individualizado quando possível, e conteúdo mínimo ([Res. 15/2024, art. 9º](https://www.in.gov.br/en/web/dou/-/resolucao-cd/anpd-n-15-de-24-de-abril-de-2024-556243024)).
- **Complemento:** informações podem ser complementadas, de forma fundamentada, em **20 dias úteis** ([Res. 15/2024, art. 6º, §3º](https://www.in.gov.br/en/web/dou/-/resolucao-cd/anpd-n-15-de-24-de-abril-de-2024-556243024)).
- **Pequeno porte:** prazos em dobro — 6 dias úteis e 40 dias úteis — ([Res. 15/2024, art. 6º, §8º](https://www.in.gov.br/en/web/dou/-/resolucao-cd/anpd-n-15-de-24-de-abril-de-2024-556243024); [Res. 2/2022, art. 14, II](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-2-de-27-de-janeiro-de-2022)), salvo potencial comprometimento à integridade física/moral ou à segurança nacional.
- **Registro:** manter o registro do incidente, inclusive o não comunicado, por **5 anos** ([Res. 15/2024, art. 10](https://www.in.gov.br/en/web/dou/-/resolucao-cd/anpd-n-15-de-24-de-abril-de-2024-556243024)).
- **Operador:** deve informar o controlador sem demora injustificada e fornecer as informações necessárias; a obrigação de comunicar à ANPD/titular é do controlador ([FAQ ANPD](https://www.gov.br/anpd/pt-br/assuntos/comunicacao-de-incidentes-de-seguranca-cis)).
- **Forma:** formulário eletrônico da ANPD; pelo encarregado ou representante com procuração ([Res. 15/2024, art. 6º, §§4º e 5º](https://www.in.gov.br/en/web/dou/-/resolucao-cd/anpd-n-15-de-24-de-abril-de-2024-556243024)).

### 7.3 Achados técnicos no contrato do pixhist

| Achado | Risco LGPD | Correção sugerida |
|---|---|---|
| Token de ingestão na URL (`/v1/hooks/{ingest_token}`) | Segredo em path pode vazar em log de proxy, histórico, Referer | Usar header `Authorization` ou URL assinada de curta duração; redigir logs; rotação |
| `PIXHIST_ADMIN_TOKEN` opcional; se ausente, `POST /v1/owners` é aberto | Qualquer um cria owner em instância hospedada | Exigir admin token no modo hospedado; recusar subir sem ele |
| Tokens de leitura sem expiração | Acesso de agente indefinitely; difícil revogar em massa | TTL, rotação, `last_used_at` (já existe), alerta de uso anômalo |
| `raw` guardado por padrão e exportável com `include_raw=1` | Excesso de dados; PII/segredos de payload bancário | Opt-in, criptografia, retenção curta, redação, auditoria |
| SQLite único com todo o histórico | Vazamento do arquivo = vazamento total | Criptografia em repouso (SQLCipher/disco), permissões, backup criptografado |
| Sem rate limit/auditoria de leitura no contrato | Exfiltração em massa via token read | Rate limit, auditoria, escopo por conta/período, alerta |
| App Android não especifica armazenamento de token | Token em prefs/backup | Keystore/EncryptedSharedPreferences; excluir do backup; biometria local |
| Sem telemetria definida | Se o fornecedor coletar, vira controlador sem base | Padrão desligado; sem PII; opt-in; aviso |
| Sem política de retenção/expurgo de backup | Dados além do prazo; difícil atender art. 16 | Política por tipo; SLA de backup; legal hold; auditoria |

### 7.4 Playbook mínimo de incidente

1. **Detectar e conter:** revogar tokens, isolar instância, preservar evidências.
2. **Avaliar:** tipos de dados (financeiro? sensível? autenticação?), número de titulares, escala, risco de fraude/roubo de identidade, criptografia.
3. **Comunicar:** operador → controlador em 24–48h (contrato); controlador → ANPD e titulares em 3 dias úteis; complemento em 20 dias úteis.
4. **Registrar:** fato, causa, medidas, decisão de comunicar ou não, por 5 anos.
5. **Remediar:** corrigir causa, revisar controles, atualizar RIPD, treinar.
6. **Prestar contas:** relatório ao titular, à ANPD e aos subprocessadores; notificar destinatários se houve compartilhamento.

---

## 8. RIPD / DPIA

### 8.1 O que a LGPD exige

O art. 38 diz que a ANPD **poderá determinar** ao controlador que elabore relatório de impacto à proteção de dados pessoais (RIPD), inclusive de dados sensíveis, com descrição dos tipos de dados, metodologia de coleta e segurança, e análise de medidas/salvaguardas/mitigação ([LGPD, art. 38](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)). **Não há, hoje, obrigação geral automática de RIPD para todo tratamento.** A ANPD pode exigir também quando o tratamento se baseia em legítimo interesse ([LGPD, art. 10, §3º](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)) e, após incidente, pode solicitar o RIPD ([Res. 15/2024, art. 8º](https://www.in.gov.br/en/web/dou/-/resolucao-cd/anpd-n-15-de-24-de-abril-de-2024-556243024)).

A regulamentação do RIPD está na agenda da ANPD (item 2), com RAIR em finalização no 1º semestre de 2026; **ainda não há resolução publicada** ([Balanço 2025–2026](https://www.gov.br/anpd/pt-br/assuntos/regulacao/agenda-regulatoria-1/agenda-regulatoria-2025-2026/balanco-agenda-regulatoria-2025-2026-01-2026.pdf/@@display-file/file); [lista de regulamentações](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd)).

### 8.2 Gatilhos práticos

- **ANPD determina** (art. 38) — obrigatório.
- **Legítimo interesse** (art. 10, §3º) — a ANPD pode pedir; o guia da ANPD, em exemplo de alto risco, recomenda elaborar o RIPD ([Guia — Legítimo Interesse](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia_orientativo_hipoteses_legais_tratamento_de_dados_pessoais_legitimo_interesse)).
- **Alto risco** na definição da Res. 2/2022: tratamento em larga escala ou que possa afetar significativamente direitos, **mais** um critério específico (tecnologia emergente, vigilância de zona pública, decisões automatizadas/perfil, dados sensíveis ou de crianças/adolescentes/idosos) ([Res. 2/2022, art. 4º](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-2-de-27-de-janeiro-de-2022)). Essa definição é do regime de pequeno porte, mas é o melhor parâmetro disponível.
- **Incidente** (Res. 15/2024, art. 8º) — a ANPD pode pedir.
- **Transferência internacional** — não há exigência explícita de RIPD na Res. 19/2024, mas o controlador deve verificar a operação, a base e o mecanismo, e as cláusulas exigem medidas de segurança compatíveis com o risco ([Res. 19/2024, arts. 4º e 9º](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-19-de-23-de-agosto-de-2024)). Na prática, o RIPD é o documento que demonstra essa análise.

### 8.3 Para o pixhist

**Modo hospedado:** fazer RIPD, ainda que não haja exigência automática. Fatores: dados financeiros; possibilidade de dados sensíveis revelados; histórico de terceiros; IA/agentes; transferência internacional; escala; risco de fraude/roubo de identidade. O RIPD deve cobrir:

- fluxos: ingestão, armazenamento, leitura, exportação, IA, suporte, backups;
- dados: categorias, volume, retenção, mascaramento;
- riscos: acesso indevido, exfiltração, reidentificação, uso secundário, decisão automatizada, transferência;
- salvaguardas: criptografia, tokens, segregação, auditoria, DPA, treinamento, resposta a incidentes;
- risco residual e aprovação do encarregado;
- revisão quando entrar novo conector, IA ou país.

**Modo auto-hospedado:** se uso doméstico, fora da LGPD; se uso profissional/MEI, fazer triagem de alto risco e RIPD se necessário ou se a ANPD pedir. O produto pode oferecer um modelo simplificado de RIPD para o usuário.

---

## 9. Agentes de tratamento de pequeno porte (Res. 2/2022)

### 9.1 Quem é

A Resolução CD/ANPD nº 2/2022 define agente de pequeno porte como microempresa, empresa de pequeno porte, startup, pessoa jurídica de direito privado inclusive sem fins lucrativos, **bem como pessoas naturais e entes privados despersonalizados** que tratam dados assumindo obrigações típicas de controlador ou operador ([Res. 2/2022, art. 2º, I](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-2-de-27-de-janeiro-de-2022)). A definição de ME/EPP remete à LC 123/2006; a de startup, à LC 182/2021 (art. 2º, II e III).

### 9.2 Quem não pode se beneficiar

Não se beneficiam das flexibilizações os pequenos agentes que: realizem tratamento de alto risco; tenham receita bruta acima dos limites da LC 123/2006 ou, para startup, da LC 182/2021; ou pertençam a grupo econômico cuja receita global ultrapasse esses limites ([Res. 2/2022, art. 3º](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-2-de-27-de-janeiro-de-2022)). O conceito de alto risco está no art. 4º: critério geral (larga escala ou impacto significativo) + critério específico (tecnologia emergente, vigilância de zona pública, decisão automatizada/perfil, dados sensíveis ou de crianças/adolescentes/idosos).

### 9.3 Flexibilizações

| Obrigação | Regra geral | Pequeno porte |
|---|---|---|
| Registro das operações (art. 37) | Completo | Simplificado (art. 9º) |
| Encarregado (art. 41) | Obrigatório | Facultativo; canal de comunicação (art. 11) |
| Segurança (art. 46) | Medidas adequadas | Política simplificada (art. 13) |
| Incidente (Res. 15/2024) | 3 dias úteis; complemento 20 | 6 dias úteis; complemento 40, salvo risco físico/moral ou segurança nacional (art. 14, II; Res. 15, art. 6º, §8º) |
| Direitos (art. 19) | Imediato/15 dias | 15 dias para declaração simplificada; 30 para completa (arts. 14, I e III, e 15) |
| Prova de enquadramento | — | 15 dias, se a ANPD pedir (art. 5º) |
| ANPD pode exigir tudo | — | Art. 16 |

### 9.4 Para o pixhist

- **Hospedado, startup/ME/EPP:** pode usar as flexibilizações se não for alto risco. Mas dados financeiros + escala + IA/decisões automatizadas podem caracterizar alto risco; nesse caso, **não** há prazo em dobro, registro simplificado nem dispensa de encarregado.
- **Hospedado, pessoa natural:** pode ser pequeno porte (art. 2º, I), mas se presta serviço a terceiros já está na LGPD; a exceção doméstica não se aplica.
- **Auto-hospedado, MEI/profissional:** pequeno porte; usar registro simplificado, canal, política de segurança simplificada e prazos em dobro; ainda precisa de base legal, princípios e direitos.
- **Auto-hospedado, doméstico:** fora da LGPD; a Res. 2/2022 não se aplica (art. 1º, parágrafo único).

---

## 10. Transferência internacional e agentes de IA

### 10.1 Regra

A transferência internacional só é permitida nas hipóteses do art. 33: país/organismo com grau de proteção adequado; garantias do controlador (cláusulas contratuais específicas, cláusulas-padrão, normas corporativas globais, selos/certificados/códigos de conduta); cooperação jurídica internacional; proteção da vida; autorização da ANPD; acordo de cooperação; política pública; consentimento específico e destacado; ou necessidade para as hipóteses dos arts. 7º, II, V e VI ([LGPD, art. 33](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)).

A Resolução CD/ANPD nº 19/2024 regulamenta o tema e aprova as cláusulas-padrão ([Res. 19/2024](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-19-de-23-de-agosto-de-2024)). Pontos:

- **Transferência** inclui transmitir, compartilhar ou **disponibilizar acesso** a outro agente ([Res. 19/2024, art. 3º, III](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-19-de-23-de-agosto-de-2024)). Acesso remoto de um agente no exterior conta.
- **A LGPD se aplica** quando o tratamento ocorre no Brasil, quando a atividade visa oferecer bens/serviços a indivíduos no Brasil ou quando os dados foram coletados no Brasil ([Res. 19/2024, art. 7º](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-19-de-23-de-agosto-de-2024); [LGPD, art. 3º](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)).
- **Base legal + mecanismo:** a transferência precisa de uma base do art. 7º ou 11 **e** de um mecanismo válido; não basta a cláusula ([Res. 19/2024, art. 9º](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-19-de-23-de-agosto-de-2024)).
- **Minimização:** a transferência deve se limitar ao mínimo necessário ([Res. 19/2024, art. 9º, parágrafo único](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-19-de-23-de-agosto-de-2024)).
- **Documento público:** o controlador deve publicar, em português, informações sobre forma, duração, finalidade, país, garantias, direitos e canal ([Res. 19/2024, art. 17, §2º](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-19-de-23-de-agosto-de-2024)).
- **Cópia das cláusulas:** o controlador deve disponibilizar ao titular, em 15 dias, a íntegra das cláusulas, observados segredos ([Res. 19/2024, art. 17, §1º](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-19-de-23-de-agosto-de-2024)).
- **Operador:** presta auxílio ao controlador ([Res. 19/2024, art. 4º, §1º](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-19-de-23-de-agosto-de-2024)).

### 10.2 Cláusulas-padrão

As cláusulas-padrão estão no Anexo II da Res. 19/2024; a validade exige adoção **integral e sem alteração** do texto, em contrato entre exportador e importador ([Res. 19/2024, art. 16](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-19-de-23-de-agosto-de-2024)). O prazo para incorporar as cláusulas aos contratos existentes era de **12 meses** contados da publicação; a Resolução foi publicada no DOU de **23/08/2024**, então o prazo terminou em **23/08/2025** ([ANPD — notícia de 23/08/2024](https://www.gov.br/anpd/pt-br/assuntos/noticias/resolucao-normatiza-transferencia-internacional-de-dados)). Desde então, contratos novos devem usar as cláusulas.

O conteúdo inclui: finalidade específica; segurança; suboperadores; direitos dos titulares em 15 dias; comunicação de incidente em 3 dias úteis; notificação de solicitação de acesso por autoridade estrangeira (cláusula 19); eliminação ao término (cláusula 20); declaração do importador de que não há lei local que o impeça de cumprir as cláusulas (cláusula 22); lei brasileira e jurisdição ([Anexo II](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-19-de-23-de-agosto-de-2024)).

### 10.3 Adequação da UE

A Resolução CD/ANPD nº 32, de 26/01/2026, reconheceu a **União Europeia** como organismo internacional com grau adequado de proteção, autorizando transferências com base no art. 33, I, para todos os Estados-Membros, os três países do EEE que não são UE (Islândia, Liechtenstein e Noruega) e as instituições/órgãos/agências da UE ([Res. 32/2026, art. 1º e parágrafo único](https://www.in.gov.br/web/dou/-/resolucao-n-32-de-26-de-janeiro-de-2026-683334547); [PDF ANPD](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/outros-documentos-e-publicacoes-institucionais/resolucao-no-32-decisao-de-adequacao-uniao-europeia-em-lingua-inglesa.pdf/@@display-file/file)). A decisão não cobre transferências exclusivamente para segurança pública, defesa, segurança do Estado ou investigação/repressão penal (art. 2º), será reavaliada em **4 anos** (art. 4º, §1º) e não impede o uso de outros mecanismos (art. 5º).

**Não há adequação dos EUA** na lista de regulamentações da ANPD até 2026-12-07 ([lista oficial](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd)). Para um agente de IA nos EUA, use cláusulas-padrão, consentimento específico (art. 33, VIII) ou outra hipótese do art. 33.

### 10.4 Quem exporta no pixhist

| Cenário | Exportador | Controlador | Mecanismo |
|---|---|---|---|
| Titular baixa o export e envia manualmente a um agente | O titular (se estiver na LGPD) | O titular | Adequação (se UE), cláusulas, consentimento ou outra hipótese; o pixhist só avisa |
| pixhist integra um agente de IA no exterior | pixhist (operador) | O titular | DPA + cláusulas-padrão; se o agente decide/usar para treino, pode ser controlador próprio e exigir base/consentimento |
| Agente acessa a API do pixhist de fora | pixhist (operador) | O titular | Acesso remoto = transferência; cláusulas/consentimento; token com escopo |
| Suboperador do pixhist no exterior (cloud, e-mail, IA) | pixhist | O titular (histórico) / pixhist (próprios fins) | Cláusulas com o suboperador; fluxo posterior autorizado; lista de subprocessadores |

**Se o titular for doméstico/exerto:** a obrigação de transferência não recai sobre ele, mas o agente de IA que recebe os dados e os trata comercialmente está sujeito à LGPD (art. 3º; Res. 19, art. 7º) e responde por sua própria base/mecanismo. O pixhist deve avisar que a exceção doméstica não acompanha o dado enviado a um serviço comercial.

### 10.5 O que documentar

- inventário de agentes/subprocessadores, país, finalidade, dados, retenção;
- mecanismo por transferência (adequação UE, cláusulas, consentimento etc.);
- DPA com cláusulas-padrão, suboperadores, incidente, direitos, auditoria, devolução/eliminação;
- documento público de transferência (art. 17, §2º);
- RIPD/avaliação de risco;
- prova de que o agente não treina modelo nem retém dados além da finalidade, salvo consentimento específico;
- registro no ROPA;
- canal para o titular pedir cópia das cláusulas.

---

## 11. Decisões automatizadas (art. 20)

### 11.1 O direito

O titular tem direito a solicitar **revisão de decisões tomadas unicamente com base em tratamento automatizado** que afetem seus interesses, incluídas as decisões destinadas a definir perfil pessoal, profissional, de consumo e de crédito ou aspectos da personalidade ([LGPD, art. 20](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)). O controlador deve fornecer informações claras e adequadas sobre critérios e procedimentos, observados segredos comercial/industrial (art. 20, §1º); a ANPD pode auditar aspectos discriminatórios (art. 20, §2º).

### 11.2 Regulamentação

Não há resolução final sobre o art. 20 até 2026-12-07. A ANPD realizou tomada de subsídios de **06/11/2024 a 24/01/2025**, com 124 contribuições, e publicou a **Nota Técnica nº 12/2025/CON1/CGN/ANPD** ([ANPD — notícia](https://www.gov.br/anpd/pt-br/assuntos/noticias/anpd-apresenta-resultados-da-tomada-de-subsidios-sobre-tratamento-automatizado-de-dados-pessoais); [NT 12/2025](https://www.gov.br/anpd/pt-br/acesso-a-informacao/participacao-social/outras-acoes/documentos/ts-06-2024-nt-12-2025-consolidacao-das-contribuicoes.pdf/@@display-file/file)). O tema está na agenda: item 1 (direitos, incluindo art. 20) e item 6 (IA), ambos em andamento no 1º semestre de 2026 ([Balanço 2025–2026](https://www.gov.br/anpd/pt-br/assuntos/regulacao/agenda-regulatoria-1/agenda-regulatoria-2025-2026/balanco-agenda-regulatoria-2025-2026-01-2026.pdf/@@display-file/file)).

A Nota Técnica registra divergência sobre a obrigatoriedade de revisão humana: alguns defendem revisão humana em casos complexos; outros, escalonamento; a nota afirma que **a LGPD não exige expressamente revisão humana**, mas os argumentos do titular devem ser analisados, e a revisão pode ser feita por humanos ou máquinas ([NT 12/2025, p. 39](https://www.gov.br/anpd/pt-br/acesso-a-informacao/participacao-social/outras-acoes/documentos/ts-06-2024-nt-12-2025-consolidacao-das-contribuicoes.pdf/@@display-file/file)). Isso é orientação, não norma vinculante.

### 11.3 O pixhist toma decisões automatizadas?

- **Dedupe/merge por `e2e_id`:** determinístico, sem decisão sobre interesses; não é art. 20.
- **Summary/group_by, log, export:** descritivo; não é decisão.
- **Categorização por IA, score de risco, limite, recomendação, flag de fraude:** pode ser decisão automatizada se afetar interesses (crédito, fraude, acesso a serviço, reputação). Aí incide o art. 20: informação sobre critérios, revisão, contestação, registro, testes de viés, RIPD.
- **Agente de IA que consome o export:** se o agente decide (nega crédito, bloqueia conta, define perfil), ele é controlador dessa decisão; o pixhist é fonte de dados. O manifesto `/v1/agent` deve avisar que o agente é responsável por sua própria conformidade e que não deve tomar decisões com efeitos significativos sem base, transparência e revisão.

### 11.4 Recomendações

- **Default:** não tomar decisões automatizadas com efeitos jurídicos ou significativos sobre o titular.
- **Se adicionar:** documentar a lógica, os critérios, os dados usados, as salvaguardas, a revisão humana e o canal de contestação; não usar dados sensíveis sem base do art. 11; testar discriminação; manter logs; incluir no RIPD.
- **Transparência:** explicar no produto e na política que resumos/estatísticas não são decisões; se houver score, dizer o que ele significa e como contestar.
- **Agentes:** no `/v1/agent`, incluir aviso de uso responsável, proibição de reidentificação, proibição de decisões automatizadas sem base e orientação para o agente consultar seu próprio jurídico.

---

## 12. Defeitos e ambiguidades no `docs/CONTRACT.md`

Estes pontos não são “bugs” de código, mas tensões entre o contrato do produto e a LGPD. Devem ser resolvidos antes do modo hospedado:

1. **Append-only × direitos de correção/eliminação.** O contrato diz que entradas nunca são editadas ou excluídas individualmente; só `DELETE /v1/owner` apaga tudo. O art. 18, III, IV e VI exige correção, anonimização, bloqueio e eliminação. Falta uma operação de redação/tombstone por entrada, com auditoria, mantendo o núcleo financeiro.
2. **`merged` não corrige.** Ele só preenche campos nulos; não corrige valor, nome ou documento errado. Não há endpoint de correção. O titular não consegue exercer o art. 18, III.
3. **Sem canal de privacidade/encarregado.** Não há contato para titulares nem para contrapartes; não há política de privacidade, ROPA, DPA ou lista de subprocessadores. No modo hospedado, isso é obrigatório (arts. 9º, 37 e 41).
4. **`raw` por padrão e `include_raw=1`.** Aumenta o risco e o volume de dados; não há retenção, redação ou auditoria específica. Deve ser opt-in, criptografado, com prazo e registro de uso.
5. **Token de ingestão na URL.** `/v1/hooks/{ingest_token}` coloca segredo no path; logs de proxy e histórico podem vazar. Usar header ou URL assinada de curta duração; redigir logs; rotação.
6. **`PIXHIST_ADMIN_TOKEN` opcional.** Se não definido, `POST /v1/owners` é aberto. No modo hospedado, a instância não deve subir sem admin token.
7. **Tokens de leitura sem expiração.** O `phk_read_` pode viver para sempre; não há TTL, rotação em massa ou alerta de uso anômalo. O `last_used_at` existe, mas não basta.
8. **Exportação em massa sem auditoria/escopo.** `GET /v1/export` devolve todo o histórico; um token read comprometido exfiltra tudo. Adicionar rate limit, escopo por conta/período, auditoria e aviso.
9. **Sem política de retenção/expurgo de backup.** `DELETE /v1/owner` apaga o banco, mas não define backups, logs, exports e cópias de agentes. O art. 16 exige eliminação após o término.
10. **Sem tratamento de dados sensíveis revelados.** Descrição livre e nome de contraparte podem revelar saúde/religião/política. Não há aviso, redação ou bloqueio de analytics/IA sobre esses campos.
11. **Sem distinção de modo self-hosted × hospedado.** O contrato não diz quem é controlador/operador, nem exige política/DPA/encarregado no modo hospedado. O produto precisa de dois perfis de conformidade.
12. **Sem aviso de transferência internacional.** O `/v1/agent` e o export não informam que o envio a um agente no exterior pode ser transferência internacional; não há orientação sobre cláusulas/consentimento.
13. **Sem aviso de decisão automatizada.** Se o produto ou o agente usar os dados para score/perfil, não há informação sobre critérios/revisão.
14. **`counterparty_document` pesquisável.** É útil para o titular, mas permite localizar uma pessoa específica; no modo hospedado, exige controle de acesso, auditoria e justificativa.
15. **Sem tratamento de crianças/adolescentes.** Não há aviso nem restrição para contrapartes menores; o art. 14 exige cuidado.
16. **Sem contato de incidente/DPA.** O contrato não prevê prazo de notificação do operador ao controlador; a Res. 15 exige que o controlador comunique em 3 dias úteis, então o operador precisa avisar antes (24–48h).

---

## 13. O que não consegui confirmar

1. **Interpretação oficial da ANPD sobre o art. 4º, I, aplicado a um serviço hospedado.** A ANPD confirma a exceção e diz que ela cai quando não é exclusivamente particular/econômica, mas não há guia específico sobre “pessoa natural usando SaaS”. A conclusão de que o provedor não herda a exceção é interpretação jurídica direta do texto, não posição expressa da ANPD.
2. **Enquadramento do pixhist hospedado como pequeno porte.** Depende de receita, estrutura, grupo econômico e risco; não tenho os dados financeiros do produto. Também não confirmei os limites numéricos exatos da LC 123/2006 e da LC 182/2021 (citei os artigos por meio da Res. 2/2022).
3. **Prazos setoriais de retenção (fiscal, contábil, AML/KYC, consumidor).** Não verifiquei o CTN, o Código Civil ou normas específicas nesta pesquisa; o desenho deve usar a obrigação aplicável ao titular, com validação jurídica.
4. **Lista exaustiva de países adequados.** A lista de regulamentações da ANPD mostra a Res. 32/2026 (UE) como a decisão de adequação; não verifiquei se há outras decisões ou atos equivalentes em 2026.
5. **Regulamentação de direitos, RIPD e decisões automatizadas após o 1º semestre de 2026.** A lista oficial e o balanço consultados não mostram resolução final; pode haver ato posterior que eu não tenha localizado. O corte é 2026-12-07.
6. **Conteúdo do Enunciado CD/ANPD nº 1/2023.** O portal do DOU não renderizou o corpo; não usei o enunciado. Não afeta as conclusões acima, mas pode haver orientação adicional.
7. **Interpretação do “legítimo interesse” para contrapartes sem relação contratual.** Não há caso concreto da ANPD; o teste é uma aplicação do guia, não um precedente. O risco de reprovação é maior para histórico longo, dados completos, descrição livre e compartilhamento com IA.
8. **Aplicação do sigilo bancário (LC 105/2001) aos dados do titular e das contrapartes.** Não analisei a fundo; o titular não é instituição financeira, mas o dado nasce de relação bancária. Recomendo validação com advogado e, no Open Finance, alinhamento com o consentimento do banco.
9. **Status do PL 2338/2023 (marco legal da IA) em 2026-12-07.** Não verifiquei se virou lei; a análise acima é só LGPD/ANPD.
10. **Se “dados financeiros” podem ser considerados sensíveis por interpretação da ANPD em algum contexto.** A lista do art. 5º, II é taxativa e a Res. 15 os trata como categoria separada; não localizei posição da ANPD em contrário.
11. **Datas exatas de publicação da Res. 18/2024 e da Res. 2/2022.** Usei as datas das resoluções e os links oficiais; para prazos, o relevante é a publicação, que pode ser conferida no DOU.
12. **Se a retificação da Res. 19/2024 de 18/08/2025 alterou alguma cláusula relevante.** Não comparei a versão retificada com a original; o texto consultado é o da página oficial.

---

## 14. Implicações para o pixhist

### 14.1 O produto deve fazer

- **Separar os dois modos.** Self-hosted doméstico: informar que a LGPD não se aplica, mas que o usuário deve respeitar a privacidade de terceiros e não publicar. Self-hosted profissional e hospedado: cumprir a LGPD.
- **Definir papéis e documentar.** No hospedado: titular controlador; pixhist operador do histórico; pixhist controlador dos próprios fins. DPA, política de privacidade, ROPA, encarregado/canal, subprocessadores.
- **Mapear bases legais por operação.** Contrato para o serviço; legítimo interesse com teste para o núcleo do histórico; obrigação legal para fiscal/contábil; consentimento para IA/marketing/compartilhamento; art. 11 para sensível revelado.
- **Minimizar.** CPF/CNPJ mascarado por padrão; chave truncada/hash; descrição opcional; `raw` opt-in e criptografado; não coletar o que não usa.
- **Atender direitos.** Canal; confirmação/acesso em 15 dias; correção; redação/tombstone; eliminação; portabilidade; oposição; art. 20 se houver decisão; notificação de destinatários; sem custo.
- **Reter e apagar.** Política por tipo; prazo do titular; legal hold; expurgo de backups; exportação antes de apagar; auditoria.
- **Proteger.** TLS, criptografia em repouso, tokens com hash (já há SHA-256), admin token obrigatório, TTL/rotação de tokens, rate limit, auditoria, MFA, logs sem PII, backups criptografados, dependências atualizadas, teste de invasão.
- **Responder a incidentes.** Playbook; operador → controlador em 24–48h; ANPD/titular em 3 dias úteis; complemento 20; registro 5 anos.
- **Fazer RIPD no hospedado.** Triagem de alto risco; documento; revisão; DPO.
- **Tratar transferência internacional.** Inventário; adequação UE; cláusulas-padrão; consentimento; documento público; subprocessadores; sem treinamento sem base.
- **Tratar decisões automatizadas.** Default sem decisão; se houver, critérios, revisão, contestação, testes, RIPD.
- **Orientar agentes.** `/v1/agent` com aviso de uso responsável; proibir reidentificação, venda, treinamento e decisões sem base; exigir que o agente tenha sua própria conformidade.
- **Oferecer modo “privado” com padrões seguros.** Sem telemetria; sem nuvem; criptografia; backup; aviso de que uso profissional muda o regime.

### 14.2 O produto não deve fazer

- **Não dizer que “a LGPD não se aplica” ao serviço hospedado.** O provedor está no escopo, ainda que o titular seja doméstico.
- **Não usar a exceção doméstica como argumento de venda** para uso empresarial, MEI, cobrança, publicação ou serviço a terceiros.
- **Não usar dados de contrapartes para treinar IA, vender relatórios, fazer marketing ou enriquecer perfil** sem base específica e transparência.
- **Não usar legítimo interesse para dados sensíveis revelados.** Use art. 11 ou redija.
- **Não chamar CPF mascarado, agregado ou hash de “anônimo”** se ainda permitir reidentificação.
- **Não guardar `raw`, CPF completo, chave telefone/e-mail ou descrição livre “por precaução”.**
- **Não colocar token em URL/log** nem deixar admin token opcional no hospedado.
- **Não prometer “apagamos tudo”** se backups, logs, exports e agentes mantêm cópias; diga o que é apagado e em quanto tempo.
- **Não manter “append-only” como desculpa para negar correção/eliminação.**
- **Não transferir para país sem adequação/cláusulas/consentimento.**
- **Não tomar decisão automatizada com efeito significativo sem revisão/contestação.**
- **Não expor contraparte a risco de fraude/roubo de identidade** por histórico completo, chave e descrição.

### 14.3 O produto deve documentar

- Termos de uso e política de privacidade com: finalidades, bases, dados, retenção, compartilhamento, subprocessadores, transferência, direitos, canal, não consentimento, segurança, incidentes.
- DPA (hospedado) e contrato de subprocessadores.
- ROPA (art. 37) e LIA (legítimo interesse).
- RIPD (hospedado; auto-hospedado profissional se alto risco).
- Política de retenção/eliminação e de backup.
- Plano de resposta a incidentes e contatos.
- Lista de subprocessadores/agentes de IA e países.
- Documento público de transferência internacional (Res. 19, art. 17, §2º).
- Aviso de que o produto não é banco, PSP, bureau de crédito ou consultoria financeira; os dados vêm do titular e podem estar mascarados/incorretos.
- Aviso de que o titular é responsável pelo uso lícito e pela privacidade de terceiros; o agente é responsável por sua própria conformidade.
- Versão e data da análise; revisão quando mudar conector, IA, país ou lei.

### 14.4 Checklist — modo auto-hospedado

**A. Enquadramento e governança**

- [ ] Definir e registrar se o uso é **doméstico/privado** ou **profissional/econômico**.
- [ ] Se doméstico: confirmar que não há cobrança, publicidade, publicação, serviço a terceiros, uso profissional ou decisão sobre terceiros.
- [ ] Se doméstico: incluir aviso de que a LGPD não se aplica, mas a privacidade/CF/CC de terceiros sim; não publicar o histórico.
- [ ] Se profissional/MEI: tratar o titular como controlador; verificar enquadramento como pequeno porte (Res. 2/2022).
- [ ] Se profissional/MEI: manter ROPA simplificado, canal de titular, política de segurança simplificada e prazos em dobro (se elegível).
- [ ] Se profissional/MEI: identificar bases legais (contrato, obrigação legal, legítimo interesse, crédito, exercício de direitos).
- [ ] Se usar dados sensíveis revelados: base do art. 11 ou redigir; não usar legítimo interesse.
- [ ] Se a contraparte for criança/adolescente: avaliar art. 14 e restringir.

**B. Dados e retenção**

- [ ] Mascarar CPF/CNPJ de contraparte por padrão; não validar como se fosse do titular.
- [ ] Truncar/hash de chave Pix; não guardar telefone/e-mail completo sem necessidade.
- [ ] Descrição livre opcional; avisar sobre dados sensíveis; permitir apagar/redigir.
- [ ] `raw` desligado por padrão; se ligar, criptografar, limitar prazo e acesso.
- [ ] Definir retenção por tipo (núcleo, PII, raw, logs, backups) e expurgo.
- [ ] Backup criptografado; testar restauração; documentar SLA de expurgo.
- [ ] Exportação antes de apagar; avisar que cópias externas não são apagadas pelo pixhist.

**C. Segurança**

- [ ] Criptografar o SQLite em repouso (SQLCipher ou disco) e proteger permissões.
- [ ] TLS no acesso; não expor a porta sem proxy reverso.
- [ ] Tokens com hash; não logar tokens; rotacionar; expirar tokens de leitura.
- [ ] `PIXHIST_ADMIN_TOKEN` definido; não deixar `POST /v1/owners` aberto.
- [ ] Redigir logs; não logar corpo, CPF, chave, descrição.
- [ ] Rate limit e auditoria de leitura/export.
- [ ] Atualizações de dependências; sem telemetria por padrão.
- [ ] App Android: token no Keystore/EncryptedSharedPreferences; fora do backup; biometria local.
- [ ] Plano de incidente: conter, avaliar, comunicar (se aplicável), registrar.

**D. Terceiros e transferência**

- [ ] Se usar VPS/cloud: DPA/termos, região, criptografia, subprocessadores.
- [ ] Se usar agente de IA: verificar país; adequação UE/cláusulas/consentimento; não enviar raw; contrato/aviso; não permitir treinamento sem consentimento.
- [ ] Se o titular for doméstico e enviar a agente comercial: avisar que o agente está sujeito à LGPD e que a exceção doméstica não o cobre.
- [ ] Se usar Open Finance: não reusar o consentimento do banco para outra finalidade; consentimento separado.

**E. Direitos e transparência**

- [ ] Canal de contato para titulares/contrapartes.
- [ ] Acesso/exportação; correção/redação; eliminação; oposição.
- [ ] Prazo interno de 15 dias; resposta imediata quando possível.
- [ ] Aviso de que o pixhist é ferramenta, não banco/PSP/bureau; dados podem ser mascarados/incorretos.
- [ ] Aviso de que o usuário é responsável pelo uso lícito e pela privacidade de terceiros.

### 14.5 Checklist — modo hospedado

**A. Papéis, contratos e governança**

- [ ] Documentar: titular = controlador; pixhist = operador do histórico; pixhist = controlador dos próprios fins.
- [ ] DPA com instruções, confidencialidade, segurança, subprocessadores, incidente, direitos, eliminação/devolução, auditoria, transferência, responsabilidade.
- [ ] Política de privacidade (art. 9º) com finalidades, bases, dados, retenção, compartilhamento, subprocessadores, transferência, direitos, canal, não consentimento, segurança.
- [ ] Encarregado (art. 41; Res. 18/2024) ou canal, se pequeno porte; publicar identidade/contato.
- [ ] ROPA (art. 37); LIA para legítimo interesse; RIPD se alto risco.
- [ ] Verificar enquadramento como pequeno porte (Res. 2/2022); se alto risco, não usar flexibilizações.
- [ ] Contrato com subprocessadores (cloud, e-mail, IA, suporte); lista pública; DPAs; fluxo posterior.
- [ ] Seguro/contrato de responsabilidade; plano de continuidade.

**B. Bases legais e transparência**

- [ ] Mapear cada operação: conta, ingestão, armazenamento, leitura, exportação, IA, analytics, marketing, segurança, cobrança.
- [ ] Titular: contrato (V), obrigação legal (II), legítimo interesse (IX) para segurança; consentimento para opcionais.
- [ ] Contrapartes: legítimo interesse com teste documentado; contrato quando houver; obrigação legal setorial; crédito (X) limitado; exercício de direitos (VI).
- [ ] Não usar legítimo interesse para sensível; usar art. 11 ou redigir.
- [ ] Consentimento específico para IA/treinamento/marketing/compartilhamento; não bundlar; revogável; provar.
- [ ] Aviso de não consentimento e consequências (art. 18, VIII; art. 9º, §3º).
- [ ] Não usar dados de contrapartes para finalidade incompatível; registrar a finalidade.

**C. Direitos e atendimento**

- [ ] Canal de privacidade e formulário; identificação do solicitante; registro.
- [ ] Confirmação/acesso em 15 dias; simplificado imediato; pequeno porte 15/30.
- [ ] Correção: endpoint/redação; não só `merged`.
- [ ] Anonimização/bloqueio/eliminação: por entrada e por titular; `DELETE /v1/owner` com cascata.
- [ ] Portabilidade: export `jsonl/csv/json/sqlite`; documentar.
- [ ] Eliminação de dados com consentimento; revogação; oposição; art. 20.
- [ ] Notificação de destinatários (art. 18, §6º); registro de compartilhamentos.
- [ ] Contrapartes: encaminhar ao titular; auxiliar; não expor; responder.
- [ ] Sem custo; resposta com razões se não puder atender de imediato (art. 18, §4º).

**D. Retenção, dados e segurança**

- [ ] Política de retenção por tipo; legal hold; expurgo; backup.
- [ ] CPF/CNPJ mascarado por padrão; chave truncada/hash; descrição opcional; `raw` opt-in/criptografado.
- [ ] Criptografia em repouso e em trânsito; segregação por owner; permissões mínimas.
- [ ] Tokens: hash, TTL, rotação, revogação, auditoria; admin token obrigatório.
- [ ] Webhook sem token em URL; header/URL assinada; redigir logs.
- [ ] Rate limit; auditoria de leitura/export; alerta de uso anômalo.
- [ ] Logs sem PII; retenção curta; acesso restrito.
- [ ] Backups criptografados; expurgo; teste de restauração.
- [ ] Dependências, patches, pentest, vulnerability disclosure; sem telemetria com PII.
- [ ] App Android: Keystore; sem backup; biometria local.

**E. Incidentes**

- [ ] Playbook; contatos; papéis; simulacro.
- [ ] Operador → controlador em 24–48h; contrato.
- [ ] ANPD/titular em 3 dias úteis (6 se pequeno porte); complemento 20 (40).
- [ ] Conteúdo mínimo (art. 6º, §2º); formulário eletrônico; encarregado/representante.
- [ ] Registro por 5 anos; causa, medidas, decisão.
- [ ] “Dados financeiros” como critério de risco; avaliar notificação.
- [ ] Notificar subprocessadores/destinatários; cooperar com a ANPD.

**F. Transferência internacional e IA**

- [ ] Inventário de agentes/subprocessadores, países, finalidades, dados, retenção.
- [ ] Mecanismo por transferência: adequação UE (Res. 32/2026), cláusulas-padrão (Res. 19/2024), consentimento específico ou outra hipótese do art. 33.
- [ ] Cláusulas-padrão integrais, sem alteração; contrato com importador; suboperadores autorizados.
- [ ] Documento público de transferência (art. 17, §2º); cópia das cláusulas em 15 dias.
- [ ] DPA/terms com o agente de IA: não treinar, não reter, não reidentificar, segurança, incidente, devolução/eliminação, auditoria.
- [ ] Se o agente for controlador próprio (ex.: treina modelo), base/consentimento específico e transparência.
- [ ] Acesso remoto conta como transferência; token com escopo e expiração.
- [ ] RIPD/avaliação de risco da transferência; registro no ROPA.
- [ ] Aviso ao titular sobre o caráter internacional e os riscos.

**G. RIPD, decisões automatizadas e pequeno porte**

- [ ] Triagem de alto risco: largura, dados sensíveis, crianças/adolescentes/idosos, decisões automatizadas, tecnologia emergente, transferência.
- [ ] RIPD com fluxos, dados, riscos, salvaguardas, risco residual, aprovação, revisão.
- [ ] Inventário de decisões automatizadas; se houver, critérios, revisão, contestação, testes de viés, logs, RIPD.
- [ ] Se não houver, documentar que dedupe/summary são determinísticos/descritivos e não art. 20.
- [ ] `/v1/agent` com aviso de uso responsável; proibir reidentificação, venda, treinamento e decisões sem base.
- [ ] Pequeno porte: registrar enquadramento; usar flexibilizações só se não for alto risco; provar em 15 dias se a ANPD pedir.
- [ ] Revisar a cada novo conector, IA, país, mudança de lei ou incidente.

**H. Correções no contrato do produto**

- [ ] Adicionar redação/tombstone por entrada, com auditoria, mantendo o núcleo financeiro.
- [ ] Adicionar correção de dados errados (não só preenchimento de nulos).
- [ ] Adicionar canal de privacidade/encarregado e fluxo de requisição.
- [ ] Adicionar política de retenção/expurgo de backups/exports.
- [ ] `raw` opt-in, criptografado, com prazo e auditoria.
- [ ] Remover token de URL; usar header/URL assinada; redigir logs.
- [ ] Exigir admin token no modo hospedado.
- [ ] Adicionar TTL/rotação/auditoria de tokens de leitura.
- [ ] Adicionar rate limit/escopo/auditoria no export.
- [ ] Adicionar aviso de dados sensíveis na descrição livre.
- [ ] Adicionar aviso de transferência internacional/agente de IA.
- [ ] Adicionar aviso de decisão automatizada, se aplicável.
- [ ] Adicionar tratamento de crianças/adolescentes e contrapartes vulneráveis.
- [ ] Adicionar SLA de incidente operador → controlador.

**I. Validação final**

- [ ] Revisão por advogado de proteção de dados.
- [ ] Teste de direitos: acesso, correção, redação, eliminação, portabilidade, oposição.
- [ ] Teste de incidente: simular vazamento e medir 3 dias úteis.
- [ ] Teste de transferência: identificar país do agente e mecanismo.
- [ ] Teste de segurança: tokens, logs, backup, criptografia, admin.
- [ ] Publicar versão e data da política; reavaliar a cada mudança relevante.
