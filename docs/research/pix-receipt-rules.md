# Pix receipts (comprovantes) and statement (extrato) rules — BCB sources

Research date: 2026-12-07. Scope: what Banco Central do Brasil (BCB) rules require of a Pix
payment receipt and of Pix entries in account statements, plus refund (devolução) receipts.
Read-only research; no repository changes.

**Current-version statement.** The current UX manual is **versão 7.3, Dezembro de 2025**,
divulgada pela **Instrução Normativa BCB nº 689, de 11/12/2025** (DOU 15/12/2025). The already
published **versão 7.4, Setembro de 2026** (IN BCB nº 774, de 3/9/2026, DOU 4/9/2026) is **not yet
in force**: it applies from **01/03/2027**. This report therefore quotes 7.3 as the current text
and flags 7.4 separately.

Primary documents used (full URLs in §11):

- **R1** — Resolução BCB nº 1/2020, Regulamento do Pix, texto vigente compilado (BCB API reports
  `VersaoNormativo` 43), consulted 2026-12-07.
- **R2** — "Requisitos Mínimos para a experiência do usuário", versão 7.3, Dezembro de 2025
  (the document the task calls "Manual de Requisitos Mínimos para a Experiência do Usuário").
- **R3** — same document, versão 7.4, Setembro de 2026, effective 01/03/2027.
- **R4** — "Manual de Padrões para Iniciação do Pix", versão 2.10.0 (IN BCB nº 769/2026,
  DOU 20/08/2026).
- **R5** — API Pix OpenAPI specification, version 2.11.0-rc1 (BCB `bacen/pix-api`), for the
  `EndToEndId`/`rtrId` field definitions.
- **R6** — BCB "Perguntas Frequentes Pix" (2020 copy, hosted by Sebrae), item 5.12, used only
  for the retention-period question and flagged as an older copy.

---

## 1. Where the receipt/statement rules live

The Regulamento do Pix itself does not contain a "comprovante" or "extrato" article. What it does
is make the UX manual a binding part of the Regulation and delegate payer-facing data to it:

> "Art. 2º Além deste documento, compõem o Regulamento do Pix: … IV - Requisitos Mínimos para a
> Experiência do Usuário;" — Resolução BCB nº 1/2020, Regulamento, art. 2º, IV
> (https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=1)

> "Art. 78. Os dados que o participante do Pix deve disponibilizar para o usuário pagador estarão
> dispostos no manual de Requisitos Mínimos para a Experiência do Usuário." — art. 78, redação
> dada pela Resolução BCB nº 269/2022
> (https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=1)

A full-text search of the consolidated Regulation (version 43) returns **no occurrence of
"comprovante" and no "extrato"**. The only five-year period I found in the consolidated text is
**art. 78-HD**, for the DICT fraud-suspicion marking (a record tied to the CPF/CNPJ and the Pix
key), which is unrelated to receipts. The operative receipt and statement requirements are
therefore in R2 (and, from 2027-03-01, R3).

The main receipt requirement is **item 13 of the chapter "Pix com Chave Pix", page 16**. The same
requirement is repeated for the other initiation journeys (manual insertion p. 21, static QR Code
p. 31, dynamic QR Code p. 38, etc.), with small journey-specific additions. The manual's own
consolidated index (Anexo I, p. 132) restates the same requirement in consolidated wording.

---

## 2. Mandatory receipt fields (payer and receiver)

### 2.1 The exact current text (R2, p. 16, item 13)

> "Disponibilizar comprovante de pagamento para os usuários pagador e recebedor durante o período
> estabelecido na regulação em vigor, contendo, no mínimo:
>
> • Nome, CPF (mascarado ou não)/CNPJ e nome do PSP do usuário pagador;
>
> • Nome, CPF (mascarado ou não)/CNPJ e nome do PSP do usuário recebedor;
>
> • Campo “Descrição” (sempre que estiver preenchido);
>
> • Valor e ID da transação;
>
> • Data e hora/minuto/segundo (horário de Brasília) da liquidação.
>
> Quando a transação envolver um PSI, o nome do PSI deve constar no comprovante.
>
> A mensagem e os campos mínimos que devem ser apresentados ao usuário estão representados na
> tela ao lado.
>
> • O ID/transação refere-se ao "EndtoEndID" presente na pacs.008;
>
> • O campo “Descrição” refere-se a “informacoesEntreUsuarios” da pacs.008;
>
> • O campo “Descrição” não deve conter tags HTML. O aplicativo do usuário pagador deve exibir os
> caracteres desse campo literalmente e, portanto, não deve renderizar links ou qualquer conteúdo
> dinâmico."

Source: R2, p. 16, item 13 —
https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf#page=16

### 2.2 The manual's own consolidated wording (Anexo I, p. 132)

> "Disponibilizar comprovante de pagamento para os usuários pagador e recebedor durante o período
> estabelecido na regulação em vigor, contendo, no mínimo, as informações do nome, do CPF
> (mascarado ou não) / CNPJ e do nome do PSP, dos usuários pagador e recebedor, do campo
> “Descrição” (sempre que estiver preenchido), além de valor e ID da transação, e
> hora/minuto/segundo (horário de Brasília) da liquidação. Quando a transação envolver um PSI, o
> nome do PSI deve constar no comprovante."

Source: R2, Anexo I, p. 132 —
https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf#page=132

### 2.3 Field-by-field answer

The manual does **not** define two different receipt field sets for payer and receiver. It
requires the PSPs of **both** users to make a payment receipt available to their respective user,
containing the **same minimum list**, and the receipt itself carries both parties' blocks. In the
p. 16 example the blocks are labelled **"INFORMAÇÕES DO DESTINATÁRIO"** (receiver) and
**"INFORMAÇÕES DO PAGADOR"** (payer).

| # | Mandatory element (verbatim wording) | Meaning / underlying data | Source |
|---|---|---|---|
| 1 | "Nome, CPF (mascarado ou não)/CNPJ e nome do PSP do usuário pagador" | Payer's name, CPF **or** CNPJ, and the payer's PSP name | R2 p. 16 item 13 |
| 2 | "Nome, CPF (mascarado ou não)/CNPJ e nome do PSP do usuário recebedor" | Receiver's name, CPF **or** CNPJ, and the receiver's PSP name | R2 p. 16 item 13 |
| 3 | "Campo “Descrição” (sempre que estiver preenchido)" | The `informacoesEntreUsuarios` field of the pacs.008; not HTML; rendered literally | R2 p. 16 item 13 |
| 4 | "Valor e ID da transação" | Transaction amount and the transaction ID; the note says the ID is the `EndtoEndID` of the pacs.008 | R2 p. 16 item 13 |
| 5 | "Data e hora/minuto/segundo (horário de Brasília) da liquidação" | Settlement date/time with seconds, Brasília time (UTC−03:00) | R2 p. 16 item 13 |
| 6 | "Quando a transação envolver um PSI, o nome do PSI deve constar no comprovante" | Payment Initiation Service Provider name, when a PSI is involved | R2 p. 16 item 13 |
| 7 | "O PSP deve identificar os demais participantes do Pix (inclusive o PSI eventualmente envolvido), no comprovante da transação, por meio do seu nome reduzido" | Participant short names, per the SPI participant list | R2 p. 10 item 14 |
| 8 | "Os comprovantes de pagamentos de transações Pix devem conter o ícone do tipo “check” em destaque no topo do documento" | The "check" icon differentiates a payment receipt from a scheduling receipt | R2 p. 10 item 16 |

Sources for rows 7–8: R2 pp. 9–10, items 14 and 16 —
https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf#page=9
and `#page=10`.

The requirement says **"contendo, no mínimo"** ("containing, at minimum"), so a PSP may add
fields; it may not omit these. The manual's example adds buttons "Extrato", "Devolução", "Salvar no
celular" and "Compartilhar" (p. 16), but the text does not make those buttons themselves the
mandatory content; the mandatory content is the list above. The "check" icon (item 16) and the
shared-PDF/image rule (item 17) are mandatory and are covered in §7.

### 2.4 Journey-specific additions / differences

The core list above applies generally. The manual adds or changes fields by initiation journey:

- **Pix with a Pix key (chave), p. 16, item 13:** the core list; no TxId field unless the journey
  is a QR Code journey.
- **Pix with manual account data, p. 21, item 08:** the same core list (same five bullets, same
  PSI rule).
- **Static QR Code, p. 31, item 13:** the core list **plus** "Mensagem do campo
  “Identificador” (TxId), sempre que estiver preenchido". When the TxId is filled, the receipt
  must **not** show the Pix key linked to the static QR Code nor the receiver's bank data
  (branch and account).
- **Dynamic QR Code / payment with due date, p. 38:** the core list **plus** "Mensagem do campo
  “Identificador” (TxId)" and "Demais informações necessárias do payload do QR Code Dinâmico …
  conforme o tipo de pagamento."
- **Pix Saque / Pix Troco, p. 81, item 19:** payer (sacador) name, CPF (masked or not) and PSP
  name; receiver name, **CNPJ** and PSP name; amount and transaction ID; settlement date/time;
  and the tariff charged when it can be determined at the time. If the tariff cannot be determined,
  item 20 requires the receipt to inform the chargeable tariff.
  Source: R2 p. 81 —
  https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf#page=81
- **Refund (devolução):** a separate field list, see §8.

The "comprovante de agendamento" (scheduling receipt) is a separate document: the manual requires
the term "Agendamento" and a "calendar clock" icon to distinguish it from a payment receipt (R2
pp. 64–65; item 16 on p. 10 requires the "check" icon on payment receipts precisely to avoid that
confusion). It is not the subject of this report, but it matters for receipt classification.

---

## 3. The transaction identifier: EndToEndID and how it is labelled

**Yes, the EndToEndID must be shown.** The mandatory field is worded **"Valor e ID da transação"**
(R2 p. 16 item 13; Anexo I p. 132), and the note identifies it explicitly:

> "O ID/transação refere-se ao "EndtoEndID" presente na pacs.008" — R2 p. 16 item 13
> (https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf#page=16)

The manual uses two spellings for the label:

- **"ID da transação"** in the normative sentence ("Valor e ID da transação").
- **"ID/Transação"** in the example receipt (e.g., `ID/Transação: 975342678309753`, p. 16; and
  `ID/Transação: 885544756782258`, p. 31).

There is **no mandated truncation or masking** of this ID in the manual. The manual's example
numbers are short placeholders (they are not valid 32-character EndToEndIDs), so the examples must
not be read as a format rule. The format is defined by the Pix message/API specifications:

- `EndToEndId`: 32 alphanumeric characters (`[a-zA-Z0-9]{32}`), described as
  "EndToEndIdentification que transita na PACS002, PACS004 e PACS008" — API Pix OpenAPI,
  `components/schemas/EndToEndId`
  (https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml).
- The same 32-character pattern applies to the refund's `rtrId` ("ReturnIdentification que
  transita na PACS004") — API Pix OpenAPI, `components/schemas/Devolucao`
  (https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml).

**R4 (Manual de Padrões para Iniciação do Pix v2.10.0) contains no "comprovante" rule.** Its
role is to define the initiation payload and the `EndToEndId`/`TxId` fields that the receipt
renders; its §3.2 table makes the `EndToEndId` mandatory in all initiation forms (R4 p. 38,
https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf#page=38).

**Do not confuse it with the TxId.** The manual has a second, distinct identifier:

- **"Identificador" (TxId)** is the `TxId` of the pacs.008. In QR Code journeys the receipt must
  show "Mensagem do campo “Identificador” (TxId), sempre que estiver preenchido" (R2 p. 31 item 13;
  p. 38). The manual's example labels it `Identificador: Churrasco` and, in the static-QR receipt,
  it can coexist with `ID/Transação`.
- The notification rules for QR Code transactions also say "O campo “Identificador” refere-se ao
  “TxId” da pacs.008" (R2 p. 9 item 13), confirming that "Identificador" is not the EndToEndID.
- The `TxId` is a separate field (`txid` in the API Pix), not the transaction identity used by
  pixhist.

**Refund receipts** require both the **refund's ID** and the **original transaction's ID**
(§8). The original ID is the pacs.008 `EndToEndID` (manual note, p. 43). The refund's own ID is the
pacs.004 `ReturnIdentification`, exposed as `rtrId` in the Pix API (API Pix OpenAPI,
`components/schemas/Devolucao`; examples start with `D`). This mapping is a cross-source synthesis:
the UX manual only spells out the original-ID side.

---

## 4. CPF/CNPJ masking in receipts and statements

### 4.1 What the manual literally requires

- **Receipt:** the field is **"CPF (mascarado ou não)/CNPJ"** — masking the CPF is **optional** for
  the payer and receiver blocks; the PSP may show the CPF masked or unmasked. The CNPJ is the
  alternative document for a legal person and is shown in full in the receipt examples. There is
  no "mascarado ou não" alternative for CNPJ.
  Source: R2 p. 16 item 13; Anexo I p. 132 —
  https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf#page=16
- **Canonical CPF mask:** the manual's example is **`***.777.888-**`** (and, in some passages,
  `**.777.888-**`). This shows the **six middle digits** (positions 4–9 of the 11-digit CPF) and
  hides the **first three digits** and the **last two check digits**; the punctuation is kept.
  Example: CPF `123.456.789-09` would appear as `***.456.789-**`.
  Source: R2 p. 16 (`***.777.888 - **`), p. 14 (`***.777.888-**`), p. 43 refund example
  (`*** .222.333 - **`), p. 81 (`*** .777.888 - **`) —
  https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf#page=16
- **PSI displays are stricter:** "as exibições do CPF de um usuário recebedor deverão sempre ocorrer
  de forma mascarada (ex: ***.777.888-**)" — R2 p. 118, item 11
  (https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf#page=118).
  This is a PSI-specific rule, not the general receipt rule.
- **Pre-confirmation screens are stricter and distinguish the two documents:** "Nome, CPF (com
  máscara) / CNPJ (sem máscara)" — R2 pp. 27, 33, 34, 118, 127
  (e.g., https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf#page=27).
  So in the pre-payment display the CPF **must** be masked and the CNPJ **must** be unmasked.
- **Receipt examples show full CNPJ:** e.g., `CNPJ: 15.436.940/0001-03` (R2 p. 10) and
  `CNPJ: 00.111.222/0001-33` (R2 p. 81) —
  https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf#page=81.
  The CNPJ is printed with the usual punctuation, not masked.

### 4.2 Statements

The statement chapter (R2 p. 40) does **not** contain a textual masking rule. Its example statement
lines show `CPF/CNPJ: ***.777.888 - **` (the same mask pattern), but that is an example, not a
normative sentence. The statement requirement is about the transaction being present and
distinguishable, not about the document mask (see §5). Treat "statements must mask CPF" as
**not confirmed as a separate mandatory rule** from the statement chapter; the example is
consistent with the receipt mask.

### 4.3 CNPJ and the alphanumeric CNPJ; 7.4 change

- The manual's examples use numeric CNPJ with punctuation. The product contract already accepts the
  alphanumeric CNPJ (`[0-9A-Z]{12}[0-9]{2}`); R4's revision history records the inclusion of an
  alphanumeric CNPJ key example on 05/09/25 (R4 p. 119). The BCB receipt rule does not change the
  document format; it just says "CNPJ".
- **From 2027-03-01 (R3, v7.4, p. 16):** for the receiver's CNPJ, the name must be the **Nome
  Fantasia** if one exists; otherwise the **Nome Empresarial/Razão Social**:
  > "Nome, CPF (mascarado ou não)/CNPJ e nome do PSP do usuário recebedor. No caso de CNPJ, o nome
  > informado deve ser o Nome Fantasia do usuário recebedor, caso exista. Caso não exista, deve ser
  > usado o Nome Empresarial/Razão Social;"
  Source: R3 p. 16 —
  https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/versoes_futuras/IV_RequisitosMinimosparaExperienciadoUsuario-versao7-4.pdf#page=16
- In v7.3 the same Nome Fantasia rule exists for pre-payment screens (R2 p. 27), but the p. 16
  receipt item does not repeat it. v7.4 makes it explicit for the receipt.

**Practical reading:** a receipt may show `***.123.456-**` for a CPF (or the full CPF, because
"mascarado ou não"), but a CNPJ is printed in full with punctuation. For the PSI's own screens the
CPF must be masked. For statements, the text does not impose a mask; the manual's example uses
one.

---

## 5. How Pix must appear in the account statement (extrato)

The manual defines the statement as:

> "Demonstrativo de pagamentos, recebimentos e devoluções realizados no Pix, em que os usuários
> obtêm acesso a informações ligadas a cada transação realizada." — R2 p. 39
> (https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf#page=39)

### 5.1 Mandatory items (R2 p. 40)

| Item | Status | Exact requirement |
|---|---|---|
| 01 | Obrigatório | "As transações Pix (pagamentos, recebimentos, saques, incluindo o montante de recursos em espécie disponibilizado em um Pix Troco, e devoluções) devem estar presentes no extrato da conta transacional, de forma que essas transações possam ser facilmente diferenciadas de transações que não são do Pix." |
| 02 | Obrigatório | "Os lançamentos das transações Pix Troco no extrato da conta transacional e no extrato específico de transações Pix, caso seja disponibilizado, devem exibir os valores da compra e do troco separadamente." |
| 03 | Obrigatório | "As transações Pix Agendado ainda não liquidadas devem ser identificadas com essa nomenclatura no extrato da conta e, caso disponibilizado, no extrato Pix, como lançamentos futuros. Alternativamente, a identificação do Pix Agendado pode ser feita em um menu de consulta específico para agendamentos." |
| 04 | Obrigatório | "Os pagamentos feitos por Pix Automático devem ser identificados como tal no extrato da conta e, caso disponibilizado, no extrato Pix. O pagamento imediato das jornadas 3 e 4 de autorização constitui uma exceção a essa regra, não devendo ser identificado com a nomenclatura Pix Automático no extrato da conta ou no extrato Pix, mas sim como uma transação Pix." |
| 05 | Obrigatório | "As devoluções referentes a transações Pix contestadas no âmbito do Mecanismo Especial de Devolução (MED) devem ser identificadas como tal no extrato da conta e, caso disponibilizado, no extrato Pix, incluindo o número do protocolo da solicitação de devolução correspondente, quando existir. Caso os recursos devolvidos sejam provenientes de conta diferente da conta recebedora da transação raiz, o nome do remetente não deve ser exibido no extrato." |
| 06 | Recomendado | "Disponibilizar extrato específico contendo apenas transações Pix." |
| 07 | Recomendado | "Opção de iniciar devolução na funcionalidade de extrato." |
| 08 | Recomendado | "Recuperação dos comprovantes de pagamento, recebimento e agendamento disponível na funcionalidade de extrato." |
| 09 | Recomendado | "Recomenda-se que as transações Pix iniciadas pelo PSI sejam identificadas no extrato do PSP com referência ao participante que prestou o serviço de iniciação." |

Source: R2 p. 40, items 01–09 —
https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf#page=40

### 5.2 What the statement line contains

The normative statement text above does **not** enumerate a separate "statement line field list".
The example on p. 40 shows lines with `Data/Hora`, `Valor debitado`/`Valor recebido`, `ID/Transação`
and `CPF/CNPJ` (masked), plus the PSP name; this is illustrative. The binding requirements are the
five mandatory items 01–05: presence and distinguishability of all Pix transactions; Pix Troco
purchase/change breakdown; scheduled Pix label; Pix Automático label; and the MED refund
label/protocol/name rule. Items 06–09 are recommendations.

The **Anexo I** repeats only the core item 01 (R2 p. 134), confirming that the distinguishing
requirement is the hard rule, not a fixed set of line fields:
https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf#page=134

### 5.3 Interaction with receipts

The manual recommends (item 08) that **retrieval of payment, receipt and scheduling receipts** be
available from the statement feature, and item 07 recommends starting a refund from the statement.
Those are recommendations, not mandatory fields. A Pix-only statement (item 06) is recommended,
not required; the account statement itself must contain the Pix transactions.

---

## 6. How long participants must keep receipts available to users

The manual's requirement is phrased as a cross-reference, not a number:

- Payment receipt: **"durante o período estabelecido na regulação em vigor"** — R2 p. 16 item 13;
  Anexo I p. 132.
- Refund receipt: **"durante o período estabelecido na regulação"** — R2 p. 43 item 07.
- Pix Saque/Troco receipt: **"durante o período estabelecido na regulação em vigor"** — R2 p. 81
  item 19.
- The statement chapter, item 08, recommends that receipt retrieval be available in the statement
  feature, but sets no period (R2 p. 40).

Source: R2 p. 16 — https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf#page=16 ;
p. 43 — `#page=43`; p. 81 — `#page=81`.

**No numeric receipt-retention period was found in the current UX manual or in the consolidated
Regulamento do Pix.** The Regulation (version 43) contains no "comprovante" or "extrato"
provision and no receipt-retention period; the only five-year period in it is **art. 78-HD** (DICT
fraud-suspicion marking), unrelated to receipts. The BCB's
2020 "Perguntas Frequentes Pix" answers the related question as follows:

> "5.12 Preciso comprovar um Pix que fiz há algum tempo atrás. É possível resgatar esse comprovante?
> Sim. As instituições deverão manter, no extrato, as transações realizadas via Pix, bem como os
> comprovantes dessas transações, pelo tempo determinado pela legislação pertinente."
> — BCB, Perguntas Frequentes Pix (copy dated September 2020), item 5.12
> (https://bibliotecas.sebrae.com.br/chronus/ARQUIVOS_CHRONUS/bds/bds.nsf/b84e6b61f73e3d6c4d3f15112eff9138/$File/30331.pdf)

**Direct answer:** the Pix rules do **not** fix a number. They require the PSP to keep the receipt
available "during the period established in the regulation in force" and the BCB FAQ says the
period is the one set by the "legislação pertinente". The specific external statute/period (for
example a five-year record-keeping rule) was **not confirmed from a primary Pix source** in this
research. A five-year figure often repeated in the market should not be presented as a Pix rule
without naming the external law.

---

## 7. Sharing / exporting the receipt

The manual treats the receipt as something the user can save and share, and imposes content rules
on the shared artifact:

1. **"Check" icon at the top.** Payment receipts must contain the "check"-type icon prominently at
   the top, expressly to differentiate them from a scheduling receipt — R2 p. 10 item 16
   (https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf#page=10).
2. **Shared PDF/image must carry the mandatory information and icons.** "As informações e ícones
   (“check” ou “calendar clock”) obrigatórios e constantes das telas de conclusão das jornadas de
   pagamento e agendamento de transações Pix devem ser disponibilizados também nos respectivos
   comprovantes gerados para fins de compartilhamento (arquivo pdf ou imagem)." — R2 p. 10 item 17
   (same URL).
3. **Participant names.** The PSP must identify the other Pix participants (including a PSI) in the
   receipt by their **short name**, per the SPI participant list — R2 p. 10 item 14
   (same URL).
4. **Description is literal; no HTML/links.** "O campo “Descrição” não deve conter tags HTML. O
   aplicativo do usuário pagador deve exibir os caracteres desse campo literalmente e, portanto,
   não deve renderizar links ou qualquer conteúdo dinâmico." — R2 p. 16 item 13.
5. **Static QR Code prohibition.** When the TxId is filled, the receipt must **not** show the Pix key
   linked to the static QR Code nor the receiver's bank data (branch and account) — R2 p. 31 item 13
   (https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf#page=31).
6. **The example receipt** includes "Salvar no celular" and "Compartilhar" actions (R2 p. 16,
   p. 31, p. 43, p. 81 examples). The normative text does not prescribe an API or a specific export
   format; it mentions **PDF or image** for shared receipts (item 17). It does not say the receipt
   must be machine-readable JSON.
7. **From 2027-03-01 (v7.4), the receipt's purpose is exclusive:** "O comprovante de pagamento deve
   ter como finalidade exclusiva registrar e demonstrar a transação realizada, sendo vedada a
   inclusão de propaganda, publicidade, ofertas comerciais, hiperlinks ou quaisquer outros
   conteúdos não relacionados à identificação, execução ou registro da transação." — R3 p. 16
   (https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/versoes_futuras/IV_RequisitosMinimosparaExperienciadoUsuario-versao7-4.pdf#page=16).
   This is a future rule, not in force on 2026-12-07, but it is the direction of travel and directly
   relevant to any receipt-export feature.

**Scope caveat:** these are obligations of Pix **participants** (PSPs), not of a third-party
aggregator such as pixhist. A pixhist-generated PDF is not an official Pix comprovante; if pixhist
reproduces the layout it should label it as a copy and must not imply it is the bank's receipt.
The bank's receipt is the artifact governed by the manual.

---

## 8. Refund (devolução) receipts

### 8.1 Exact requirement (R2 p. 43, item 07)

> "Disponibilizar comprovante da devolução, durante o período estabelecido na regulação, contendo,
> no mínimo, nome e CPF (mascarado ou não) / CNPJ do destinatário da devolução, nome do PSP do
> destinatário da devolução, data da transação original, valor da transação original, data da
> devolução, valor da devolução e ID da devolução e da transação original. A mensagem e os campos
> mínimos que devem ser apresentados ao usuário estão representados na tela ao lado.
>
> • O ID/transação refere-se ao "EndtoEndID" presente na pacs.008 original;
>
> • A “Descrição” corresponde ao campo “informacoesEntreUsuarios” da pacs.004;
>
> O campo “Descrição” não deve conter tags HTML. O aplicativo do usuário remetente da devolução
> deve exibir os caracteres desse campo literalmente e, portanto, não deve renderizar links ou
> qualquer conteúdo dinâmico."

Source: R2 p. 43, item 07 —
https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf#page=43

### 8.2 Field list

| # | Mandatory field (verbatim) | Meaning |
|---|---|---|
| 1 | "nome e CPF (mascarado ou não) / CNPJ do destinatário da devolução" | Name and CPF/CNPJ of the refund recipient (the party receiving the returned money) |
| 2 | "nome do PSP do destinatário da devolução" | Refund recipient's PSP name |
| 3 | "data da transação original" | Original Pix date |
| 4 | "valor da transação original" | Original Pix amount |
| 5 | "data da devolução" | Refund date |
| 6 | "valor da devolução" | Refund amount |
| 7 | "ID da devolução e da transação original" | Refund ID **and** original transaction ID |

The p. 43 example additionally shows `Valor devolvido`, `Valor atualizado`, `Descrição`, the
original-receipt block (`Recebimento`, `ID/Transação`, `Pagador`, `CPF/CNPJ`, `Data/hora`,
`Valor original`, `PSP`, `Identificador`) and the refund's own `ID/Transação`/`Data/hora`. The note
maps the **original** `ID/Transação` to the pacs.008 `EndtoEndID`; the **refund's own** ID is the
pacs.004 `ReturnIdentification`, exposed as `rtrId` in the Pix API (`D…` examples, 32 alphanumeric
characters). This refund-ID mapping is a cross-source synthesis, not a sentence in the UX manual.

### 8.3 Related refund rules

- **Partial refunds are allowed:** "Deve ser oferecida ao usuário a possibilidade de realizar
  devoluções parciais dos recursos recebidos." — R2 p. 43 item 05. The refund receipt's "valor da
  devolução" can therefore be less than the original amount.
- **Aggregate view:** "O valor agregado de todas as devoluções feitas para uma determinada
  transação deve ser de fácil consulta pelo usuário." — R2 p. 43 item 08.
- **90-day refund window:** the refund flow is for receipts from the last 90 days; error messages
  must cover "prazo superior a 90 dias" — R2 p. 42 item 01 (90-day refund functionality) and
  p. 44 item 10 (error messages), e.g.
  https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf#page=44.
  This is a flow rule, not a receipt field.
- **MED refunds in the statement:** must be identified as MED refunds and include the refund
  request protocol number when it exists; if the funds come from a different account than the
  original receiver's account, the sender's name must not be shown in the statement — R2 p. 40
  item 05.
- **Description source:** the refund's "Descrição" is the pacs.004 `informacoesEntreUsuarios`; it
  must not contain HTML and must be rendered literally (R2 p. 43 item 07). The manual also says the
  field is optional for the user to fill in the refund flow (item 06), but if filled it appears on
  the receipt.

---

## 9. What could not be confirmed from a primary source

1. **A numeric receipt-retention period.** The current manual says "during the period established
   in the regulation in force"; the consolidated Regulation has no receipt-retention period (its
   only five-year rule, art. 78-HD, is about DICT fraud markings); the 2020 BCB FAQ
   says "pelo tempo determinado pela legislação pertinente" without naming the law. No primary Pix
   source with a concrete number (e.g., 5 years) was found. The exact external statute and period
   remain unconfirmed.
2. **Whether CPF masking is mandatory in account statements.** The statement chapter has no
   masking sentence; only its example shows `***.777.888 - **`. The mandatory nature is
   unconfirmed; the receipt item's "mascarado ou não" is explicit, the statement's is not.
3. **The exact digit rule of the mask as a normative sentence.** The manual gives examples
   (`***.777.888-**`, `**.777.888-**`), not a prose rule. The reading "hide the first three and the
   last two, show the middle six" is derived from the examples, not quoted from a rule.
4. **CNPJ masking on receipts.** The explicit "CNPJ (sem máscara)" language is in pre-confirmation
   screens (R2 pp. 27, 33, 34, 118, 127), not in the p. 16 receipt item. The receipt examples show
   full CNPJ; treating full CNPJ as the receipt rule is an inference from the examples plus the
   related screen rule.
5. **Whether payer and receiver receive literally identical documents.** The manual uses one
   minimum list and one example for "os usuários pagador e recebedor"; it does not define two
   separate field sets. The exact layout may differ by PSP; the mandatory content is the same.
6. **Whether the full 32-character EndToEndID must be printed, or a shortened form is acceptable.**
   The text says the ID is the EndToEndID; the example uses short placeholders; no truncation rule
   was found. The full 32-character value is the safe reading.
7. **The current BCB FAQ page.** Only a September 2020 copy of the BCB Pix FAQ was retrieved (the
   Sebrae-hosted PDF); the current BCB page did not render usable content in this research. The
   quoted item 5.12 is from that 2020 copy.
8. **The human-readable consolidated Regulation page vs. the API metadata.** The BCB normativos API
   reports `VersaoNormativo` 43 for Resolução BCB nº 1/2020; the human "Exibe Normativo" page is an
   Angular app and was not independently parsed. The version number is therefore API-derived.
9. **The "regulação em vigor" cross-reference.** It may point to a rule outside the documents
   checked (consumer, tax, AML, or a BCB record-keeping act). The specific act was not identified.

---

## 10. Implications for pixhist

**Legal scope (must not overclaim).** The receipt and statement requirements in R2/R3 bind Pix
**participants** (PSPs). pixhist is a self-hosted aggregator, not a Pix participant. Its exported
PDF/PNG must not be presented as an official "comprovante Pix" or as the bank's statement; label it
as a copy/reproduction and keep the original receipt. The bank's receipt is the authoritative
artifact.

**Receipt parsing (canonical ingest).**

- Parse **both party blocks**: payer and receiver names, CPF/CNPJ, and PSP names. Use the owner-side
  block for the holder test; the other side becomes `counterparty`.
- Parse **"ID/Transação" / "ID da transação"** as the `e2e_id`; do **not** use "Identificador"
  (TxId) as the entry identity. `txid` is a separate nullable field.
- Parse **"Data e hora/minuto/segundo"** as Brasília time with seconds; convert to UTC for
  `occurred_at` (the contract's time convention).
- Parse the amount as the Pix amount. For Pix Troco, the receipt also shows purchase, change and
  final value; the contract has a single `amount_cents`, so the breakdown can only live in `raw`/
  `description` unless the contract grows (do not widen the contract here; report the gap).
- Parse **"Descrição"** as text; strip nothing, do not render HTML; store it as `description`.
- Parse the **PSI name** when present. The canonical schema has no `psi` field, so keep it in `raw`
  (and possibly in `description` only if the user explicitly wants it; do not overload silently).
- Store **masked CPF exactly as printed** (`***.123.456-**`); never validate it as a CPF, never try
  to unmask it. CNPJ is full and should be stored digits-only if it is the owner side, or as
  printed if it is the counterparty (the contract allows masked counterparty documents).
- Accept **alphanumeric CNPJ** (12 alphanumeric + 2 numeric) on both sides; do not assume all
  digits.
- Receipts may be **text, PDF with a text layer, or JSON**; the contract does not accept images and
  does not OCR scanned PDFs. A PDF without a text layer must be rejected as `unparseable_receipt`,
  not guessed. Preserve the extracted original text in `raw`; if the original PDF itself must be
  retained, that is a separate blob-storage decision outside the current canonical schema.

**Receipt identity and refunds.**

- `e2e_id` for a payment = the 32-char `EndToEndID` from the receipt. Keep it verbatim,
  case-sensitive; do not truncate it for storage (the `short_id` is a derived display value).
- A refund receipt contains **two** IDs: the refund's own ID (`rtrId`, `D…`, 32 chars) and the
  original transaction's `e2e_id`. Set the refund entry's `e2e_id` to the refund ID and
  `refund_of` to the original ID; never collapse the two.
- A refund can be partial; `amount_cents` is the refund amount, not the original amount. The
  original amount and date belong in `raw` unless a dedicated field is added.
- The refund receipt's "Descrição" comes from pacs.004 `informacoesEntreUsuarios`; it is a different
  field from the original Pix description. Do not overwrite the original entry's description.

**Masking and the holder test.**

- The receipt may show a **masked owner-side CPF** ("mascarado ou não"). A full document match is
  then impossible. Follow the contract's visible-character rule: compare only the visible
  characters; a contradiction is `holder_mismatch`, an absence of contradiction is not proof. Do
  not reject a receipt solely because the owner-side CPF is masked.
- CNPJ is shown in full; a CNPJ owner-side document can be validated normally (including the
  alphanumeric check digits). The contract's "same 8-char root" rule applies.
- The statement/log display can reuse the receipt's masked form; do not unmask for display.

**Statement / log rendering.**

- pixhist's `GET /v1/log` is not the bank's official statement; it can present a Pix-only history
  (the manual recommends this), but must not claim to be the account statement.
- Represent refunds distinctly (the contract already has `kind=refund` and `refund_of`); for MED
  refunds, the protocol number is not in the canonical schema; keep it in `raw` or add a
  product-level note (contract decision, not this lane).
- Scheduled Pix (`Pix Agendado`) and automatic Pix (`Pix Automático`) are statement labels, not
  `kind` values. pixhist's schema has only `pix`/`refund`; if the product wants those labels, they
  must be derived from `raw`/connector metadata, not invented as new `kind` values without a
  contract change.
- The statement example's `ID/Transação` and masked `CPF/CNPJ` are illustrative; do not treat them
  as a separate mandatory statement field list.

**Retention and deletion.**

- Do not hardcode a 5-year (or any) retention period for receipts based on the Pix rules; the Pix
  rules do not fix one. Store the history indefinitely (the product's premise), and apply the
  owner's LGPD erasure (`DELETE /v1/owner`) as the contract requires. If a legal retention policy
  is added later, document the external statute; do not attribute it to the Pix manual.
- Keep the original receipt file/text in `raw` (or an adjacent blob) because the parsed fields are
  not a legal substitute for the receipt.

**Receipt-like exports (if pixhist adds one).**

- If pixhist generates a PDF/PNG "comprovante" from stored data, include the mandatory fields:
  payer and receiver name + CPF/CNPJ + PSP, description, amount, EndToEndID with the
  "ID/Transação" label, and settlement date/time with seconds in Brasília time.
- Include the "check" icon at the top to distinguish it from a scheduling receipt; identify
  participants by short name; do not render HTML/links from the description; when the source is a
  static QR Code with a TxId, do not print the Pix key or the receiver's bank data.
- From **2027-03-01**, if the export is meant to mirror the v7.4 receipt, keep it exclusively
  transactional: no ads, offers, hyperlinks or unrelated content.
- Label the export as a pixhist copy, not an official bank receipt; do not use bank trademarks.

**Contract observations (report, do not edit docs/CONTRACT.md).**

- The contract has no field for the **PSI** name, the **MED protocol**, the **Pix Troco**
  purchase/change breakdown, or the **original amount** on the refund entry itself. These are
  present in real receipts but cannot be represented in the canonical Pix entry; they currently
  survive only in `raw`.
- The contract's `counterparty.document` explicitly allows masked values; the owner-side document
  is validated. The receipt can mask the owner-side CPF, so the holder test must be
  visible-character-based, as described above.
- The contract's `txid` is separate from `e2e_id`; this matches the manual's "Identificador" vs
  "ID/Transação" distinction. Do not merge them in the parser or the export.

---

## 11. Source URLs

1. **R1 — Resolução BCB nº 1/2020, Regulamento do Pix (texto vigente compilado, versão 43):**
   https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=1
   (API used for the text: `https://www.bcb.gov.br/api/conteudo/app/normativos/exibenormativo?p1=Resolu%C3%A7%C3%A3o%20BCB&p2=1`)
2. **R2 — Requisitos Mínimos para a experiência do usuário, versão 7.3, Dezembro de 2025**
   (IN BCB nº 689, de 11/12/2025, DOU 15/12/2025):
   https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf
   - p. 9–10 (general obligations, items 14–17): `#page=9`, `#page=10`
   - p. 16 (receipt item 13): `#page=16`
   - p. 21 (manual insertion receipt): `#page=21`
   - p. 31 (static QR receipt): `#page=31`
   - p. 38 (dynamic QR receipt): `#page=38`
   - p. 40 (statement): `#page=40`
   - p. 43 (refund receipt): `#page=43`
   - p. 81 (Pix Saque/Troco receipt): `#page=81`
   - p. 132 (Anexo I, consolidated receipt wording): `#page=132`
   - p. 134 (Anexo I, statement item 01): `#page=134`
3. **R3 — Requisitos Mínimos, versão 7.4, Setembro de 2026** (IN BCB nº 774, de 3/9/2026,
   DOU 4/9/2026; effective 01/03/2027):
   https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/versoes_futuras/IV_RequisitosMinimosparaExperienciadoUsuario-versao7-4.pdf
   - p. 16 (receipt item 13/14, exclusive-purpose paragraph, CNPJ name rule): `#page=16`
4. **R4 — Manual de Padrões para Iniciação do Pix, versão 2.10.0** (IN BCB nº 769, de 19/08/2026,
   DOU 20/08/2026):
   https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf
   - revision history: p. 119 (the `19/08/26 2.10.0` entry, and the `05/09/25` alphanumeric CNPJ
     entry); §3.2 table (EndToEndId required in initiation): p. 38.
5. **R5 — API Pix OpenAPI, version 2.11.0-rc1** (repository `bacen/pix-api`):
   https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml
   - `components/schemas/EndToEndId` (32 alphanumeric; PACS002/004/008)
   - `components/schemas/Devolucao.rtrId` (ReturnIdentification in PACS004; 32 alphanumeric)
6. **R6 — BCB, Perguntas Frequentes Pix** (copy dated September 2020; item 5.12):
   https://bibliotecas.sebrae.com.br/chronus/ARQUIVOS_CHRONUS/bds/bds.nsf/b84e6b61f73e3d6c4d3f15112eff9138/$File/30331.pdf
7. **IN BCB nº 689/2025 (discloses v7.3):**
   https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Instru%C3%A7%C3%A3o%20Normativa%20BCB&numero=689
8. **IN BCB nº 774/2026 (discloses v7.4):**
   https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Instru%C3%A7%C3%A3o%20Normativa%20BCB&numero=774
9. **IN BCB nº 769/2026 (discloses Manual de Padrões v2.10.0):**
   https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Instru%C3%A7%C3%A3o%20Normativa%20BCB&numero=769

---

### Handoff summary (five lines)

1. Current UX manual is **v7.3 (Dec/2025, IN BCB 689/2025)**; v7.4 (Sept/2026, IN 774/2026) only
   takes effect **2027-03-01**.
2. A Pix payment receipt must contain: payer and receiver **name + CPF (masked or not)/CNPJ + PSP
   name**, **Descrição** when filled, **amount and transaction ID** (the `EndtoEndID`), and
   **settlement date/time with seconds in Brasília time**, plus the PSI name when applicable
   (R2 p. 16 item 13).
3. The ID is labelled **"ID da transação"** / **"ID/Transação"**; it is the `EndtoEndID`, not the
   **"Identificador" (TxId)**. The canonical mask is **`***.777.888-**`** (middle six digits
   visible); CPF may be unmasked on receipts, CNPJ is shown in full.
4. Statements must contain all Pix transactions (payments, receipts, withdrawals incl. Pix Troco
   cash, refunds), easily distinguishable; Pix Troco must show purchase/change separately; Pix
   Agendado, Pix Automático and MED refunds have specific labels; a Pix-only statement is
   recommended, not mandatory (R2 p. 40).
5. Receipts must be available "during the period established in the regulation in force"; **no
   numeric period is fixed by the Pix rules** (the 2020 FAQ says "legislação pertinente"), and
   refund receipts have their own field list including both the refund ID and the original
   transaction ID (R2 p. 43).
