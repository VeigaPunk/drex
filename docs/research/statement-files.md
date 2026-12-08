# Statement-file import as a Pix-history fallback

Research lane: `ResStatementFiles` · target date: 2026-12-07 · repository: `pixhist` (read-only)

Scope: can a bank statement file (OFX, CSV, PDF, XLS/XLSX, FEBRABAN CNAB 240)
replace or supplement the Pix connectors when the owner does not have API/webhook
access? The answer is evaluated against `docs/CONTRACT.md` v1, whose identity rule is
`(e2e_id, account_id)` where `e2e_id` is the real Pix end-to-end id
(`^[ED][0-9]{8}[0-9]{12}[A-Za-z0-9]{11}$`), never minted by pixhist.

## 0. Verdict (short)

**No.** None of the statement formats reviewed for the ten banks carries the Pix
`endToEndId` as a structured field. The FEBRABAN CNAB 240 statement layout has no
such field either: Segment E carries a Pix *category* (`120`/`209`/`223`) and
free-text `Histórico` / `Nº Documento/Complemento`, but no `endToEndId`. The
Banco Central's Pix API messages carry it; the Open Finance Brasil *Accounts API*
does not; no BCB/FEBRABAN statement-export standard containing it was found.

Statement files can therefore **not** produce entries that satisfy pixhist's
"every entry is keyed by a real endToEndId" rule. They can support reconciliation
and enrichment, but any direct ingestion would require a new identity namespace
(and a contract change), not a fallback into `pix`.

---

## 1. Direct answers

### Q1. Which file exports do the ten banks offer account holders?

Formats differ between pessoa física (PF) and pessoa jurídica (PJ); PJ accounts are
the ones with CNAB 240.

| Bank | Consumer (PF) exports | Business (PJ) / other | Evidence |
|---|---|---|---|
| **Nubank** | PDF, OFX (official, by e-mail/app); CSV (account statement, 2026) | same app flow, PF and PJ (official 2021 post) | [Nubank official 2021](https://comunidade.nubank.com.br/novidades/post/exporte-extratos-diretamente-de-sua-conta-nubank-pelo-app-rbRYnw8qndyPd2S); [Monuvi 2026 CSV guide](https://monuvi.com.br/como-baixar-extrato-nubank); [PhinApp format table](https://phinapp.com/docs/pt-BR/imports/bank-statements) |
| **Itaú** | PDF, OFX, CSV, Excel (XLS/XLSX); official FAQ says "escolha o formato" but does not name them | CNAB 240 statement layouts (Itaú/Itaú BBA) | [Itaú official FAQ](https://www.itau.com.br/atendimento-itau/para-voce/conta-corrente/como-consultar-o-meu-extrato-itau-e-o-que-significam-as-siglas-do-extrato); [Categorizei Itaú](https://categorizei.com.br/bancos/itau/); [PhinApp](https://phinapp.com/docs/pt-BR/imports/bank-statements); [Itaú CNAB 240 manual (2011)](https://download.itau.com.br/bankline/conciliacao_bancaria_%20240.pdf); [Itaú BBA CNAB 240 manual (2018)](https://download.itau.com.br/bankline/ItauBBA/Conciliacao_Bancaria_240_ItauBBA.pdf) |
| **Bradesco** | CSV, PDF; OFX reported by some guides but **not** in PhinApp's supported table (possible discontinuation — unverified) | CNAB 240 conciliação bancária | [Conta Azul Bradesco CSV](https://ajuda.contaazul.com/hc/pt-br/articles/37830098322317-Extrato-do-Bradesco-como-exportar-em-CSV); [H4money Bradesco OFX guide](https://www.h4money.com.br/guia/ofx-bradesco); [PhinApp](https://phinapp.com/docs/pt-BR/imports/bank-statements); [Bradesco CNAB 240 layout v5](https://assets.bradesco/content/dam/portal-bradesco/assets/pessoajuridica/pdf/solucoes-integradas/outros/layout-de-arquivo/conciliacao_bancaria_240_posicoes_v_5.pdf) |
| **Banco do Brasil** | CSV (internet banking only), OFX, PDF | CNAB 240 Segment E/F and `DEB558`/`DEB668` for PJ; BB API de Extratos is PJ-only | [Conta Azul BB CSV](https://ajuda.contaazul.com/hc/pt-br/articles/37835476984973-Extrato-do-Banco-do-Brasil-como-exportar-em-CSV); [Categorizei BB](https://categorizei.com.br/bancos/banco-do-brasil/); [BB file layouts](https://www.bb.com.br/site/pro-seu-negocio/aplicativos-leiautes-de-arquivos/); [BB API Extratos](https://www.bb.com.br/site/developers/api-extratos/) |
| **Caixa** | OFX (internet banking, "arquivo para gerenciadores financeiros"); PDF (app; unverified); CSV not confirmed | CNAB 240 extrato eletrônico (PJ) | [Conta Azul Caixa OFX](https://ajuda.contaazul.com/hc/pt-br/articles/115007757767-Caixa-Econ%C3%B4mica-Federal-como-exportar-o-extrato-em-OFX); [Caixa CNAB 240 extrato, v005 May/2022](https://www.caixa.gov.br/Downloads/extrato-eletronico-conciliacao-bancaria/Manual_de_Leiaute_CNAB_240_Extrato_Eletronico_Para_Conciliacao_Bancaria.pdf) |
| **Santander** | OFX, PDF, CSV, Excel | "Extrato Eletrônico" PJ (page currently 403/404 from here; formats unverified) | [Conta Azul Santander OFX](https://ajuda.contaazul.com/hc/pt-br/articles/115007917008-Integra%C3%A7%C3%A3o-banc%C3%A1ria-via-OFX-como-exportar-extrato-em-OFX-do-Santander); [PhinApp](https://phinapp.com/docs/pt-BR/imports/bank-statements) |
| **Inter** | PDF, CSV, OFX (app and internet banking, up to 2 years) | same; also a proprietary complete-statement API | [Inter official help](https://ajuda.inter.co/conta-digital-pessoa-fisica-e-mei/como-acessar-o-extrato-da-conta-digital-pf-kids-ou-you/); [Inter developer portal](https://developers.inter.co/references/extrato) |
| **C6 Bank** | PDF, OFX (PF; CSV unconfirmed) | OFX, CSV, XLS (PJ) — official article title | [C6 official PJ article](https://ajuda.c6bank.com.br/s/article/Como-solicitar-o-extrato-em-OFX-CSV-e-XLS-para-Pessoa-Jur%C3%ADdica); [C6 blog](https://www.c6bank.com.br/blog/extrato-bancario); [PhinApp](https://phinapp.com/docs/pt-BR/imports/bank-statements); [H4money C6 OFX](https://www.h4money.com.br/guia/ofx-c6) |
| **Mercado Pago** | PDF; CSV/Excel ("planilha") on the web; no OFX documented | Conta Negócio reports (PDF/planilha) | [Mercado Pago official blog](https://www.mercadopago.com.br/blog/blog/extrato-historico-transacoes-mercado-pago); [Mercado Pago report fields](https://www.mercadopago.com.br/developers/pt/docs/reports/account-money/report-fields); [Categorizei Mercado Pago](https://categorizei.com.br/bancos/mercado-pago/) |
| **PicPay** | PDF, CSV (since 2025; pre-2025 PDF/histórico only) | PJ: PDF, CSV, Excel, OFX | [PicPay PF official](https://meajuda.picpay.com/hc/pt-br/articles/4408499088525-Como-baixar-o-extrato-em-PDF); [PicPay PJ official](https://ajudaempresas.picpay.com/hc/pt-br/articles/20394079449371-Como-posso-exportar-o-extrato-do-PicPay-Empresas-diretamente-no-aplicativo) |

Notes:
- OFX in Brazil is mostly SGML OFX 1.0.2 (`OFXHEADER:100`, `CHARSET:1252`); XML OFX 2.x
  also exists. The fixtures below show the SGML form (e.g. the
  [Itaú fixture](https://github.com/americofreitasjr/statement-parser/blob/main/fixtures/ofx/itau-conta-corrente.ofx)
  starts with `OFXHEADER:100` and `CHARSET:1252`).
- PDF is a presentation format, not a data format. Several banks password-protect the
  PDF with CPF/CNPJ digits; PhinApp documents this and extracts text only when the
  password is supplied ([PhinApp](https://phinapp.com/docs/pt-BR/imports/bank-statements)).

### Q2. For each bank, how does a Pix row look, and do e2e / name / document appear?

Legend: **e2e** = Pix `endToEndId`; **name** = counterparty name; **doc** = counterparty
CPF/CNPJ (not the bank's own document number). Where no public raw export was found,
the table gives the bank's documented literal/field convention and says so; that is
weaker evidence than a fixture and is listed in §3. "No" in the e2e column means no
e2e field appears in the reviewed documentation/sample for that format; it is not a
proof that no bank-specific free-text field could ever contain one.

| Bank | Documented Pix row / convention | e2e | Name | Doc |
|---|---|---|---|---|
| Nubank | `Data,Valor,Identificador,Descrição`; e.g. `22/08/2026,-119.19,id-0004,Transferência enviada pelo Pix - Mercado São Jorge` | No | Sometimes, after ` - ` in `Descrição` | No |
| Itaú | OFX `<MEMO>PIX TRANSF  FULANO 02 01</MEMO>`, `<FITID>20240102003</FITID>`, `<CHECKNUM>20240102003</CHECKNUM>`; QR: `PIX QRS ...` | No | Yes, embedded/truncated in `MEMO` | No in OFX; detailed Excel reportedly carries name + CPF/CNPJ |
| Bradesco | OFX `<MEMO>Transfe Pix Rem: CLIENTE CLIENTE s de 01/09</MEMO>`, `<FITID>N202B1:02/09/24:5000.0:1614247: ...</FITID>`, `<CHECKNUM>1614247</CHECKNUM>` | No | Yes, after `Rem:`/`Transfe Pix` | No (`CHECKNUM` is the bank's document, not CPF/CNPJ) |
| Banco do Brasil | Documented literals `Pix - Enviado` / `Pix - Recebido`; no public raw export found | No | Sometimes in the description | No |
| Caixa | No public Pix row found. CNAB 240 layout has **no Pix category** in its 2022 version; the 32-char complement is defined as `Número do Sub-CF` | No | Not documented | No |
| Santander | PDF: `02/12 PIX ENVIADO` / `DESTINATARIO PIX` / `-- 2.747,53`; `Nº Documento` is `--` for Pix | No | Sometimes in the description | No |
| Inter | OFX `<MEMO>Pix recebido - freela site</MEMO>` (public synthetic example); official files are PDF/CSV/OFX | No in file sample; **yes** in the proprietary complete-statement API (`detalhes.endToEndId`) | Yes in `MEMO`/description; API has payer/payee names | No in file sample; API has `cpfCnpjPagador`/`cpfCnpjRecebedor` |
| C6 Bank | No public Pix row found; C6 states the statement shows payment type (Pix), counterparty name, date, value, balances | No | Yes, per C6's statement description | No |
| Mercado Pago | Report columns `SOURCE_ID`, `TRANSACTION_TYPE`, `PAYMENT_METHOD_TYPE`, `TRANSACTION_AMOUNT`, `TRANSACTION_DATE`, `DESCRIPTION`, `OPERATION_TAGS`; Pix = `PAYMENT_METHOD_TYPE=bank_transfer` + `OPERATION_TAGS=PIX` | No | Possibly in `DESCRIPTION`; no dedicated name field | No |
| PicPay | PDF table `Data / Estabelecimento / Valor (R$)` (credit-card invoice example); account statement shows type, origin/destination, payment method | No | Yes, "origem ou destino" / `Estabelecimento` | No |

#### Nubank — details

- Official post (2021-09-21): export from the app, receive **PDF and OFX** by e-mail;
  valid for PF and PJ; statement goes up to the previous day
  ([Nubank official](https://comunidade.nubank.com.br/novidades/post/exporte-extratos-diretamente-de-sua-conta-nubank-pelo-app-rbRYnw8qndyPd2S)).
- CSV format documented in 2026: header `Data,Valor,Identificador,Descrição`, comma
  separated, decimal point, signed amount; `Identificador` is Nubank's unique code
  for the transaction, used to recognize the same row when the period is downloaded
  again ([Monuvi](https://monuvi.com.br/como-baixar-extrato-nubank)); it is Nubank's
  own transaction code, not the Pix `E…` id.
- Public illustrative CSV (header corroborated; rows contain synthetic ids/dates):
  ```
  Data,Valor,Identificador,Descrição
  05/08/2026,4850.00,id-0000,Transferência recebida - Salário
  22/08/2026,-119.19,id-0004,Transferência enviada pelo Pix - Mercado São Jorge
  ```
  ([xassoma/gastos `nubank-conta.csv`](https://github.com/xassoma/gastos/blob/main/exemplos/nubank-conta.csv)).
- PhinApp states the Nubank CSV carries the **same identifiers as the OFX**
  ([PhinApp](https://phinapp.com/docs/pt-BR/imports/bank-statements)).
- No reviewed Nubank OFX Pix fixture exists (the public statement-parser fixture has
  no transactions). OFX has `<FITID>`, `<NAME>`, `<MEMO>` by schema
  ([OFX 2.2](https://financialdataexchange.org/wp-content/uploads/2025/12/OFX-2.2.pdf)),
  but none of those is an e2e; no Nubank document shows the e2e in a statement.

#### Itaú — details

- Official FAQ: on the statement page use "Salvar como", choose the format and the
  statement tabs; it does not list the formats
  ([Itaú](https://www.itau.com.br/atendimento-itau/para-voce/conta-corrente/como-consultar-o-meu-extrato-itau-e-o-que-significam-as-siglas-do-extrato)).
- Categorizei states PDF, Excel, CSV, OFX for the account statement (and PDF/Excel/CSV
  for the card invoice), with common Pix description `PIX TRANSF`
  ([Categorizei](https://categorizei.com.br/bancos/itau/)).
- PhinApp supports OFX/PDF/Excel for Itaú; its detailed Excel reportedly contains the
  counterparty's **razão social and CPF/CNPJ**, while the OFX groups `SISPAG
  FORNECEDORES` payments ([PhinApp](https://phinapp.com/docs/pt-BR/imports/bank-statements)).
- Anonymized OFX fixture (statement-parser):
  ```
  <STMTTRN>
  <TRNTYPE>DEBIT
  <DTPOSTED>20240102100000[-03:EST]
  <TRNAMT>-30.00
  <FITID>20240102003
  <CHECKNUM>20240102003
  <MEMO>PIX TRANSF  FULANO 02 01
  </STMTTRN>
  ```
  ([fixture](https://github.com/americofreitasjr/statement-parser/blob/main/fixtures/ofx/itau-conta-corrente.ofx)).
  The same file has `PIX QRS DESTINATARIO dos 20 01` for QR-code Pix. There is no
  `<NAME>` and no e2e. `CHECKNUM` repeats the FITID, so it is not a counterparty
  document.
- Itaú's CNAB 240 manuals are analysed in §3.

#### Bradesco — details

- CSV: internet banking only, `Saldos e Extratos > Extrato Mensal / Por Período >
  Salvar como arquivo > CSV (separado por vírgulas)`
  ([Conta Azul](https://ajuda.contaazul.com/hc/pt-br/articles/37830098322317-Extrato-do-Bradesco-como-exportar-em-CSV)).
- OFX is described by third-party guides
  ([H4money](https://www.h4money.com.br/guia/ofx-bradesco)), but PhinApp's supported
  table lists only PDF and CSV for Bradesco, not OFX
  ([PhinApp](https://phinapp.com/docs/pt-BR/imports/bank-statements)). Treat current
  Bradesco OFX availability as **unverified**.
- Anonymized OFX fixture:
  ```
  <STMTTRN>
  <TRNTYPE>CREDIT
  <DTPOSTED>20240902000000[-03:EST]
  <TRNAMT>5000.00
  <FITID>N202B1:02/09/24:5000.0:1614247: Transfe Pix: Rem: CLIENTE CLIENTE s de  01/09
  <CHECKNUM>1614247
  <MEMO>Transfe Pix Rem: CLIENTE CLIENTE s de 01/09
  </STMTTRN>
  ```
  ([fixture](https://github.com/americofreitasjr/statement-parser/blob/main/fixtures/ofx/bradesco-conta-corrente.ofx)).
  Bradesco's FITID is a composite of type/date/amount/doc/memo — a change in memo or
  amount formatting would change the FITID.
- No e2e, no counterparty CPF/CNPJ. `CHECKNUM` is the bank's document number.

#### Banco do Brasil — details

- CSV: internet banking only, `Conta Corrente > Conta Corrente > Consultar > Extrato`,
  `Salvar no Formato: Arquivo CSV`
  ([Conta Azul](https://ajuda.contaazul.com/hc/pt-br/articles/37835476984973-Extrato-do-Banco-do-Brasil-como-exportar-em-CSV)).
- Categorizei lists PDF and OFX, with Pix descriptions `Pix - Enviado` and
  `Pix - Recebido` ([Categorizei](https://categorizei.com.br/bancos/banco-do-brasil/)).
- PJ file layouts: `DEB558` (conciliation statement), `DEB668` (intraday), and CNAB 240
  Segment E / Segment F
  ([BB layouts](https://www.bb.com.br/site/pro-seu-negocio/aplicativos-leiautes-de-arquivos/)).
- No public raw BB Pix export was found, so the literal strings above are documented
  conventions, not a verified line from a bank file.

#### Caixa — details

- OFX: `Conta por Período > Gerar Arquivo para Gerenciadores Financeiros > OFX`;
  Caixa offers a "completo" and a "resumido" OFX, and Conta Azul accepts only the
  complete one ([Conta Azul](https://ajuda.contaazul.com/hc/pt-br/articles/115007757767-Caixa-Econ%C3%B4mica-Federal-como-exportar-o-extrato-em-OFX)).
- Caixa's CNAB 240 statement manual (May/2022, layout v005) is analysed in §3: its
  Segment E does not list Pix categories and explicitly defines the 32-char
  complement as `Número do Sub-CF`, not an e2e.
- No public Caixa Pix statement row was found. Do **not** assume a memo convention
  without a bank sample.

#### Santander — details

- OFX export is documented by Conta Azul
  ([Conta Azul](https://ajuda.contaazul.com/hc/pt-br/articles/115007917008-Integra%C3%A7%C3%A3o-banc%C3%A1ria-via-OFX-como-exportar-extrato-em-OFX-do-Santander)).
- PhinApp supports OFX/PDF/CSV/Excel and says the PDF, CSV and Excel of the *extrato de
  conta* share the same identifiers
  ([PhinApp](https://phinapp.com/docs/pt-BR/imports/bank-statements)).
- Anonymized PDF fixture:
  ```
  DataDescriçãoNº DocumentoMovimento(R$)Saldo(R$)
  02/12PIX ENVIADO
  DESTINATARIO PIX
  ---2.747,53
  --
  ```
  The parser's normalized description is `PIX ENVIADO DESTINATARIO PIX -`
  ([fixture](https://github.com/americofreitasjr/statement-parser/blob/main/fixtures/pdf/santander/santander-202412.txt),
  [expected JSON](https://github.com/americofreitasjr/statement-parser/blob/main/fixtures/pdf/santander/santander-202412.expected.json)).
  The `Nº Documento` column is `--` for these Pix rows, so even the bank's own
  document number is absent.
- No e2e, no counterparty CPF/CNPJ.

#### Inter — details

- Official: app and internet banking export **PDF, CSV, OFX**, up to 2 years
  ([Inter](https://ajuda.inter.co/conta-digital-pessoa-fisica-e-mei/como-acessar-o-extrato-da-conta-digital-pf-kids-ou-you/)).
- Public synthetic OFX example:
  ```
  <STMTTRN>
  <TRNTYPE>CREDIT
  <DTPOSTED>20261122000000[-3:BRT]
  <TRNAMT>350.00
  <MEMO>Pix recebido - freela site
  </STMTTRN>
  ```
  ([xassoma/gastos `banco-inter.ofx`](https://github.com/xassoma/gastos/blob/main/exemplos/banco-inter.ofx)).
  The example has no FITID, so it cannot be used to judge Inter's real FITID; it does
  show the `Pix recebido - <descrição>` memo convention. No e2e.
- Important exception: Inter's **complete statement API** (`/banking/v2/extrato/completo`)
  returns `detalhes` with `endToEndId`, `nomePagador`, `cpfCnpjPagador`,
  `nomeRecebedor`, `cpfCnpjRecebedor`, `txId`, etc.
  ([Inter developer portal](https://developers.inter.co/references/extrato); a copy of
  the OpenAPI is in [`edusouza/inter-pj-cli`](https://github.com/edusouza/inter-pj-cli)).
  This proves the bank has the data, but it is a proprietary API response, not the
  PDF/CSV/OFX file export. Whether the CSV/OFX also contain the e2e is unverified.

#### C6 Bank — details

- Official PJ article title: "Como solicitar o extrato em OFX, CSV e XLS para Pessoa
  Jurídica?" — confirms **OFX, CSV, XLS** for PJ
  ([C6](https://ajuda.c6bank.com.br/s/article/Como-solicitar-o-extrato-em-OFX-CSV-e-XLS-para-Pessoa-Jur%C3%ADdica)).
- C6's blog says the statement shows date, value, payment type (Pix, TED, DOC, boleto,
  card), establishment/counterparty name, and opening/closing balances; the app can
  export a PDF by e-mail
  ([C6 blog](https://www.c6bank.com.br/blog/extrato-bancario)).
- PhinApp supports C6 OFX and PDF, and notes the C6 OFX does **not** inform the balance
  ([PhinApp](https://phinapp.com/docs/pt-BR/imports/bank-statements)).
- No public C6 Pix row was found. No e2e, no counterparty document is documented.

#### Mercado Pago — details

- Official blog: web export offers PDF or "planilha" (CSV/Excel); app offers PDF
  ([Mercado Pago blog](https://www.mercadopago.com.br/blog/blog/extrato-historico-transacoes-mercado-pago)).
- The account-money report glossary defines the columns: `SOURCE_ID` (Mercado Pago
  transaction id), `TRANSACTION_TYPE`, `PAYMENT_METHOD_TYPE` (`bank_transfer` =
  bank transfer **and Pix**), `TRANSACTION_AMOUNT`, `TRANSACTION_DATE`,
  `DESCRIPTION`, `OPERATION_TAGS` (`PIX`, `CASHOUT`, `EXTRACASHOUT`)
  ([Mercado Pago report fields](https://www.mercadopago.com.br/developers/pt/docs/reports/account-money/report-fields)).
- A composed row (from the field glossary, **not** a literal export):
  ```
  SOURCE_ID=1234567890; TRANSACTION_TYPE=SETTLEMENT; PAYMENT_METHOD_TYPE=bank_transfer;
  OPERATION_TAGS=PIX; TRANSACTION_AMOUNT=150.00; DESCRIPTION="Pix recebido";
  TRANSACTION_DATE=2026-12-07T15:00:00Z
  ```
- There is no e2e field and no dedicated counterparty name/document field. The Pix
  identification is by payment-method type and operation tag.
- Categorizei documents the description literals `Pix recebido` / `Pix enviado`
  ([Categorizei](https://categorizei.com.br/bancos/mercado-pago/)).

#### PicPay — details

- PF official: PDF and CSV, generated in the app, also e-mailed; periods before
  2025 only via support and **without CSV**
  ([PicPay PF](https://meajuda.picpay.com/hc/pt-br/articles/4408499088525-Como-baixar-o-extrato-em-PDF)).
- PJ official: PDF, CSV, Excel, OFX, sent by e-mail
  ([PicPay PJ](https://ajudaempresas.picpay.com/hc/pt-br/articles/20394079449371-Como-posso-exportar-o-extrato-do-PicPay-Empresas-diretamente-no-aplicativo)).
- PicPay's PDF table convention (example is a **credit-card invoice**, not the account
  statement): `Data | Estabelecimento | Valor (R$)`, e.g. `21/11 | AMAZONMKTPLC*LPAR... |
  147.16`
  ([parser/example](https://github.com/BenKefa/Ler_Extrato_Git)).
- The account statement itself, per PicPay, shows "tipo de movimentação, origem ou
  destino e forma de pagamento"
  ([PicPay PF](https://meajuda.picpay.com/hc/pt-br/articles/4408499088525-Como-baixar-o-extrato-em-PDF)).
- No e2e; no documented counterparty CPF/CNPJ. PhinApp says PicPay PDF and CSV share
  identifiers ([PhinApp](https://phinapp.com/docs/pt-BR/imports/bank-statements)).

### Q3. Does FEBRABAN CNAB 240 statement carry a Pix identifier, and where?

**No dedicated Pix e2e field.** The official FEBRABAN layout (V11.0, 2026-09-11)
defines the statement as *Extrato de Conta Corrente para Conciliação Bancária*
(section 3.3) with a single obligatory detail record, **Segmento E**. Its fields are:

| Field (Segmento E) | Positions | Size | Content |
|---|---|---|---|
| Natureza do Lançamento | 109–111 | 3 | `DPV`/`SCR`/`SSR`/`CDS` |
| Tipo do Complemento | 112–113 | 2 | `00` = no complement; `01` = origin bank/agency |
| Complemento do Lançamento | 114–133 | 20 | For `01`: bank 114–116, agency 117–121, blanks 122–133 |
| Data Contábil | 135–142 | 8 | `DDMMAAAA` |
| Data do Lançamento | 143–150 | 8 | `DDMMAAAA` |
| Valor | 151–168 | 16.2 | signed by the next field |
| Tipo (D/C) | 169 | 1 | `D`/`C` |
| Categoria | 170–172 | 3 | Pix appears only as `120`/`209`/`223` |
| Código Histórico | 173–176 | 4 | bank code |
| Histórico | 177–201 | 25 | free text |
| Nº Documento / Complemento | 202–240 | 39 | free text; for automatic conciliation the document number must be ≤ 6 numeric digits |

Source: FEBRABAN *Layout Padrão CNAB 240 V11.0*, section 3.3.2, pp. 103–107 and field
definitions G084–G095, pp. 211–213
([PDF](https://cmsarquivos.febraban.org.br/Arquivos/documentos/PDF/Layout%20padrao%20CNAB240%20V%2011_0%20-%202026_09_11.pdf)).

Pix-related identifiers in the standard are **category codes only**:
- `120` (debit) and `209` (credit) = "Transferência Interbancária (TED, Pix)";
- `223` (credit) = "Crédito Pix via QrCode";
- `G085` has only `00`/`01`; `01` describes the *origin bank/agency*, not Pix;
- `G095` does not define an e2e; it says the document number for automatic
  conciliation cannot exceed 6 numeric positions and the complement is
  bank-limited.

There is **no** `endToEndId` field, no 32-char Pix-id field, and no field whose
definition mentions Pix's end-to-end id. The only "E2EID" in V11.0 is in the
optional Split Payment segment X-07 (`ID Split`, type `001 = E2EID (Pix)`), which is
about split-payment tax allocation, not the Pix transaction identity.

Bank-specific layouts confirm the gap, and show why the free-text fields are not a
reliable substitute:

| Bank layout | Segment E document/complement fields | Pix-specific? |
|---|---|---|
| **Itaú** (CNAB 240, Feb/2011) | `202–234` = 33 blanks ("complemento de registro"); `235–240` = 6-char `Nº Documento` | No Pix categories (manual predates Pix); no e2e |
| **Itaú BBA** (CNAB 08.5, Sep/2018) | `202–205` origin agency, `206–207` zeros, `208–212` origin account, `213` DAC, `214` inscription type, `215–228` emitter inscription, `229–234` blanks, `235–240` 6-char document | Categories `223 = Crédito Pix via QR Code` and `120/209` mention Pix; no e2e field |
| **Bradesco** (Conciliação 240 v5.0) | `202–208` = 7-char `Nº Documento`; `209–240` = 32-char **"2ª linha do extrato"** | Categories `120/209` include PIX, `223` is Pix QR; no e2e definition |
| **Caixa** (Extrato Eletrônico v005, May/2022) | `202–208` = 7-char `Nº Documento`; `209–240` = 32-char `Complemento` | `Tipo Complemento` is always `00`; note 11 defines the complement as `Número do Sub-CF`; category table has no Pix code |

Sources: Itaú 2011
([PDF](https://download.itau.com.br/bankline/conciliacao_bancaria_%20240.pdf)),
Itaú BBA 2018
([PDF](https://download.itau.com.br/bankline/ItauBBA/Conciliacao_Bancaria_240_ItauBBA.pdf)),
Bradesco v5
([PDF](https://assets.bradesco/content/dam/portal-bradesco/assets/pessoajuridica/pdf/solucoes-integradas/outros/layout-de-arquivo/conciliacao_bancaria_240_posicoes_v_5.pdf)),
Caixa v005
([PDF](https://www.caixa.gov.br/Downloads/extrato-eletronico-conciliacao-bancaria/Manual_de_Leiaute_CNAB_240_Extrato_Eletronico_Para_Conciliacao_Bancaria.pdf)).

Document identifiers, for exact citation: Caixa manual **38.185 v005** (May/2022);
Itaú **"Layout de Arquivos – CNAB240 – Versão 5.0"** (February 2011); Itaú BBA
**"Layout de Arquivos Versão CNAB 08.5"** (September/2018); Bradesco
**"Manual de Procedimentos Nº4008.524.0184, Versão 08"** / **"Layout Conciliação
Bancária 240 Posições - Versão 5.0"**.

The 32/33-char free fields are *long enough* for a 32-char e2e, so a bank could put it
there. But no reviewed standard mandates it, no field label says so, and Caixa
explicitly uses its 32-char field for an internal Sub-CF. A statement parser cannot
assume the e2e is there; doing so would be a bank-specific, undocumented extension.

CNAB 240 **payment** segments are different: Segment A/B and J-52 (Pix QR) carry Pix
key/URL/txid and payment data in remittance files. That is the initiation side; the
e2e is assigned by the payer's PSP when the Pix is initiated and travels in the Pix
API/ISO 20022 messages
([BCB manual](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf)),
not in the CNAB remittance. Those fields do not help statement import. Also, CNAB 240
is a corporate ("Empresa") layout
([Itaú](https://download.itau.com.br/bankline/conciliacao_bancaria_%20240.pdf),
[Bradesco](https://assets.bradesco/content/dam/portal-bradesco/assets/pessoajuridica/pdf/solucoes-integradas/outros/layout-de-arquivo/conciliacao_bancaria_240_posicoes_v_5.pdf));
the PF/consumer exports are OFX/CSV/PDF, which have the same e2e gap.

### Q4. Does BCB or FEBRABAN define a standard statement export with the endToEndId?

**No standard statement export containing the endToEndId was found.**

- **FEBRABAN CNAB 240** is the standard statement layout; as shown above, Segment E
  has no e2e field
  ([V11.0](https://cmsarquivos.febraban.org.br/Arquivos/documentos/PDF/Layout%20padrao%20CNAB240%20V%2011_0%20-%202026_09_11.pdf)).
- **FEBRABAN's 2024 nomenclature standardization** covers deposit/withdrawal literals
  (including `PIX SAQUE` and `PIX TROCO`), not Pix transfer identities and not e2e
  ([FEBRABAN news](https://portal.febraban.org.br/noticia/4141/pt-br/),
  [nomenclature spreadsheet](https://cmsarquivos.febraban.org.br/Arquivos/documentos/MSExcel/1_2_2024_final.xlsx)).
- **BCB's Pix API** carries `EndToEndId` in its messages; the *Manual de Padrões para
  Iniciação do Pix* lists `EndToEndId` as an API field, and the API Pix webhook payload
  includes `endToEndId`
  ([BCB manual](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf)).
  That is an API, not a statement file. No BCB-published CNAB/OFX/CSV statement
  format was found in the reviewed material.
- **Open Finance Brasil Accounts API** (the regulated statement-like API) has
  `AccountTransactionsData.transactionId`, `transactionName`, `partieCnpjCpf`,
  `transactionAmount`, `transactionDateTime` — and **no** `endToEndId` field
  ([OpenAPI 2.4.1, `AccountTransactionsData`](https://raw.githubusercontent.com/OpenBanking-Brasil/openapi/main/swagger-apis/accounts/2.4.1.yml)).
  This is important for the existing `open_finance` connector (see §4).
- The only statement-like surface found with an e2e is **bank-proprietary**: Inter's
  `/banking/v2/extrato/completo` returns `detalhes.endToEndId`
  ([Inter developer portal](https://developers.inter.co/references/extrato)). It is
  not a FEBRABAN/BCB standard and not a file export.

The only surfaces reviewed where the e2e is present are the **Pix API messages** and
the **Pix receipt/comprovante** (the latter is why pixhist has a `receipt` connector).
Neither is a statement file.

### Q5. What unique key can deduplicate when the e2e is absent, and how reliable is it?

Ranked by reliability:

| Key | Scope / how to use | Reliability | Why |
|---|---|---|---|
| **OFX `<FITID>`** | `(ispb, branch, account, FITID)`; FITID is unique within the FI+account, not globally | **High when the bank keeps it stable**; medium overall | OFX 2.2 says FITID's primary purpose is duplicate detection, unique within the account and FI, and clients should use `FI + ACCTID + FITID` as a global key ([OFX 2.2 §3.2.3, pp. 84–85](https://financialdataexchange.org/wp-content/uploads/2025/12/OFX-2.2.pdf)). But real banks have changed FITIDs when a transaction's state changed ([Quinthar 2008](http://blog.quinthar.com/2008/12/ofx-fitids-not-as-permanent-as-you.html)), and composite FITIDs can change if memo/amount formatting changes (Bradesco fixture). |
| **Bank-native transaction id** | `(account_id, native_id)`; Nubank `Identificador` (CSV), Mercado Pago `SOURCE_ID` (report), Inter `idTransacao` (API) | **High for Nubank** (same id in CSV and OFX per PhinApp); **medium-high** for others | Nubank documents `Identificador` as the code that recognizes the same transaction on re-download ([Monuvi](https://monuvi.com.br/como-baixar-extrato-nubank)); PhinApp says Nubank CSV/OFX, Inter PDF/CSV/OFX, Bradesco PDF/CSV, PicPay PDF/CSV and Santander PDF/CSV/Excel share identifiers ([PhinApp](https://phinapp.com/docs/pt-BR/imports/bank-statements)). Mercado Pago `SOURCE_ID` is a platform transaction id, not an e2e ([MP fields](https://www.mercadopago.com.br/developers/pt/docs/reports/account-money/report-fields)). |
| **Composite fingerprint** | `(account, posted_date, amount_cents, direction, normalized memo, document)` | **Low–medium**; use only with manual review | Two identical Pix to the same counterparty on the same day are indistinguishable; date can shift between formats; memo is truncated (CNAB 25 chars) and varies; document numbers repeat or are blank for Pix (Santander `--`). A false merge loses a real transaction; a false split duplicates it. |
| **Running-balance chain** | If every row has balance-after: validate `prev_balance ± amount = balance`; use it to disambiguate identical rows | **High for validation**, not for identity | OFX has only the statement-level `LEDGERBAL`, not a per-row balance; some CSVs/PDFs do print a balance column (Santander fixture, Itaú Excel). It proves a row is distinct only in context, and a missing/incorrect row breaks the chain. |
| **File hash** | Hash the file; skip if the exact file was already imported | **High for exact re-import, useless for overlapping periods** | A re-export with a different period, ordering, or formatting has a different hash and will duplicate rows. |
| **CNAB record sequence** | `(bank, account, file sequence, record number)` | **Low across files** | `Nº do Registro` resets per lote/file; `Nº Documento` is bank-defined and may repeat; there is no standard cross-file unique id. |

Bottom line: FITID or a bank-native transaction id is the only defensible dedup key,
and it must be namespaced by institution + account. A composite key is a heuristic,
not an identity. **None of these keys reconstructs the e2e**; they only prevent
duplicate imports.

---

## 2. Why statement import cannot satisfy the pixhist contract

`docs/CONTRACT.md` v1 requires:
- identity `(e2e_id, account_id)`;
- `e2e_id` matching `^[ED][0-9]{8}[0-9]{12}[A-Za-z0-9]{11}$`, stored verbatim;
- `kind: pix|refund`, with a refund's `e2e_id` being the `D…` return id and `refund_of`
  pointing to the original `E…`;
- `source` ∈ `api | bcb_pix_webhook | open_finance | receipt`;
- `connector` ∈ `api | bcb_pix_webhook | open_finance | receipt`.

The statement files reviewed do not contain an `E…`/`D…` id as a structured field
(at best a bank-specific free text), so:
1. There is no value to put in `e2e_id`. Minting one from FITID/date/amount would
   create a fake Pix identity, collide with the real id namespace, and break
   `/v1/pix/{id}`, `short_id`, `refund_of`, and the git-like log semantics.
2. `kind=refund` cannot be reconstructed: statements may show a credit that is a
   refund, but not the original `E…` or the `rtrId` (`D…`), so `refund_of` cannot be
   linked.
3. `source` and `connector` have no `statement` value; adding one is a contract change,
   not an implementation detail.
4. Two of the owner's accounts can hold the same e2e (own-account transfer); without
   the e2e, statement import cannot merge the two sides and may double-count.
5. Statement timestamps are often date-only (CSV `dd/mm/yyyy`, PDF date, OFX
   `DTPOSTED` at `00:00`), so `occurred_at` cannot be reconstructed to the Pix
   instant; any value would be an approximation.

**Verdict:** statement import is **not a conforming connector** for v1. It can be a
reconciliation/auxiliary import only if it is kept out of the `pix` table and
identity namespace, or it requires a v2 contract with an explicit non-e2e identity
kind and `provisional` labeling.

---

## 3. What could not be confirmed from a primary source

Marked **unverified**; do not treat as fact.

1. **Current Bradesco OFX availability.** Guides say OFX; PhinApp's supported table
   says PDF/CSV only. Possibly discontinued for PF. No official Bradesco page could be
   fetched (403).
2. **Caixa CSV and current PDF formats.** Only OFX was confirmed by a current guide;
   Caixa's official consumer help page was not reachable. No Caixa Pix row sample.
3. **C6 PF formats.** The official PJ article confirms OFX/CSV/XLS; the PF help
   article is JavaScript-only and did not render. PF OFX/PDF is from PhinApp/H4money;
   PF CSV is unconfirmed.
4. **Itaú CSV current availability and exact Excel columns.** Categorizei lists CSV;
   PhinApp supports OFX/PDF/Excel, not CSV. The detailed Excel's name+CPF/CNPJ claim is
   from PhinApp, not from an Itaú manual.
5. **Nubank CSV official documentation.** Official 2021 post mentions PDF/OFX; CSV is
   documented by Monuvi (2026) and PhinApp. The public CSV example is synthetic.
6. **Whether any bank's OFX/CSV puts the e2e in a free-text field.** No public sample
   was found. The CNAB free fields are long enough, but no layout mandates it. A
   bank-specific extension could exist; it is not documented in the reviewed material.
7. **Inter CSV/OFX fields.** The proprietary API has `detalhes.endToEndId`; whether the
   CSV/OFX export includes it is unverified (the public OFX example has no FITID and no
   e2e).
8. **Mercado Pago "extrato" CSV headers vs the developer report glossary.** The
   glossary is for account-money reports; the consumer "Baixar relatório" may use
   Portuguese headers. The Pix identification (`bank_transfer` + `PIX` tag) is from the
   glossary.
9. **PicPay account-statement CSV columns.** The PDF example available is a credit-card
   invoice (`Data | Estabelecimento | Valor`), not the account statement.
10. **Santander official format page.** It returned 403/404; formats are from Conta
    Azul/PhinApp.
11. **Statement retention windows** (except Inter's official 2 years) and whether
    older periods include the same fields.
12. **Whether statement PDFs ever print the e2e in a footer/annotation.** A receipt is
    a separate document where the e2e is expected; the statement layouts reviewed do
    not show it.

---

## 4. Implications for pixhist

### Must

- **Do not add a `statement` connector/source in v1.** It cannot satisfy the e2e
  identity rule; adding it would make the product's core promise false.
- **Keep `e2e_id` authoritative.** Validate its shape and ISPB/timestamp plausibility
  if desired, but never synthesize it from FITID, date, amount, or memo. The 32-char
  format has no check digit, so shape validation is not authenticity validation
  (`[INFERENCE]` from the documented format).
- **If statement import is ever added, isolate it.** Use a separate
  `statement_lines` table/namespace keyed by
  `(account_id, format, source_key)` where `source_key` is FITID or the bank-native
  transaction id; keep `matched_e2e_id` nullable and manually/agent-confirmed. Never
  write these rows into `pix` or expose them as `PixEntry`.
- **Use FITID/native id, not composite, when available.** Namespace it by
  `(ispb, branch, account)`; document that FITID is FI+account scoped, not global
  ([OFX 2.2](https://financialdataexchange.org/wp-content/uploads/2025/12/OFX-2.2.pdf)).
- **Document the per-bank format matrix** (PF vs PJ, OFX/CSV/PDF/Excel, CNAB 240) and
  state that statement import is reconciliation-only, not a Pix source.
- **Prefer receipts/API for individual transactions.** The `receipt` connector is the
  only file-based surface that can carry a real e2e; the BCB webhook/API and Inter's
  complete API are richer than any statement file.

### Must not

- Do not claim "OFX/CSV import gives you Pix history keyed by e2e". It does not.
- Do not parse a CNAB `Complemento`/`Nº Documento`/`2ª linha` as an e2e without a
  bank-specific, documented contract. Caixa's own layout uses that field for a Sub-CF;
  Bradesco calls it "2ª linha do extrato"; Itaú leaves it blank.
- Do not assume counterparty CPF/CNPJ is present. It is usually absent; only some
  detailed Excel/API surfaces have it (Itaú detailed Excel per PhinApp; Inter complete
  API).
- Do not treat `Nº Documento`, `CHECKNUM`, or the bank's `SOURCE_ID` as a Pix e2e. They
  are bank/platform document ids with different scope and semantics.

### Contract defect to report to the coordinator (outside this file's scope)

`POST /v1/ingest/open-finance` says the body is an **Open Finance Brasil Accounts API
transactions response**, and the contract requires each entry to have an `e2e_id`.
The standard Accounts API `AccountTransactionsData` has **no `endToEndId`**; it has
`transactionId`, `transactionName`, `partieCnpjCpf`, etc.
([OpenAPI 2.4.1](https://raw.githubusercontent.com/OpenBanking-Brasil/openapi/main/swagger-apis/accounts/2.4.1.yml)).
Unless the implementation requires a non-standard extension or maps `transactionId`
to `e2e_id` (not guaranteed by the spec), that connector cannot satisfy the identity
rule either. Options: use the Pix payments API (which carries `endToEndId`), or define
a v2 non-e2e identity for OFB transactions, or reject OFB entries that lack a real
e2e. This is a contract ambiguity, not a statement-file issue, but it has the same
root cause: not every statement-like surface carries the Pix end-to-end id.

### Suggested documentation language

> pixhist keys every Pix entry by the real `endToEndId` assigned by the Pix
> arrangement. Bank statement files (OFX, CSV, PDF, CNAB 240) do not carry that id;
> they are accepted only as reconciliation material and never become Pix entries.
> For individual transactions, use the Pix receipt (comprovante), the BCB API Pix
> webhook, or a bank API that returns `endToEndId`.

### If a future contract allows provisional entries

Require, at minimum:
- `identity_kind: e2e | statement` (or a separate table);
- `provisional: true` and `source_format` (`ofx|csv|pdf|cnab240`);
- `source_key` (FITID/native id) and `source_key_scope`;
- never auto-merge provisional rows into `pix`; matching to an existing e2e must be
  explicit and reversible;
- exports/`/v1/log` must label provisional rows so an agent does not mistake them for
  real Pix;
- refunds cannot be linked from statement-only data.

---

## 5. Source index

Primary:
- FEBRABAN CNAB 240 V11.0 (2026-09-11): https://cmsarquivos.febraban.org.br/Arquivos/documentos/PDF/Layout%20padrao%20CNAB240%20V%2011_0%20-%202026_09_11.pdf
- Caixa CNAB 240 extrato v005 (May/2022): https://www.caixa.gov.br/Downloads/extrato-eletronico-conciliacao-bancaria/Manual_de_Leiaute_CNAB_240_Extrato_Eletronico_Para_Conciliacao_Bancaria.pdf
- Itaú CNAB 240 (2011): https://download.itau.com.br/bankline/conciliacao_bancaria_%20240.pdf
- Itaú BBA CNAB 08.5 (2018): https://download.itau.com.br/bankline/ItauBBA/Conciliacao_Bancaria_240_ItauBBA.pdf
- Bradesco CNAB 240 conciliação v5: https://assets.bradesco/content/dam/portal-bradesco/assets/pessoajuridica/pdf/solucoes-integradas/outros/layout-de-arquivo/conciliacao_bancaria_240_posicoes_v_5.pdf
- OFX 2.2 specification: https://financialdataexchange.org/wp-content/uploads/2025/12/OFX-2.2.pdf
- BCB Manual de Padrões para Iniciação do Pix: https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf
- Open Finance Brasil Accounts API 2.4.1: https://raw.githubusercontent.com/OpenBanking-Brasil/openapi/main/swagger-apis/accounts/2.4.1.yml
- FEBRABAN 2024 nomenclature: https://portal.febraban.org.br/noticia/4141/pt-br/ and https://cmsarquivos.febraban.org.br/Arquivos/documentos/MSExcel/1_2_2024_final.xlsx

Official bank/help pages:
- Nubank: https://comunidade.nubank.com.br/novidades/post/exporte-extratos-diretamente-de-sua-conta-nubank-pelo-app-rbRYnw8qndyPd2S
- Itaú: https://www.itau.com.br/atendimento-itau/para-voce/conta-corrente/como-consultar-o-meu-extrato-itau-e-o-que-significam-as-siglas-do-extrato
- Inter: https://ajuda.inter.co/conta-digital-pessoa-fisica-e-mei/como-acessar-o-extrato-da-conta-digital-pf-kids-ou-you/ and https://developers.inter.co/references/extrato
- C6 PJ: https://ajuda.c6bank.com.br/s/article/Como-solicitar-o-extrato-em-OFX-CSV-e-XLS-para-Pessoa-Jur%C3%ADdica
- C6 blog: https://www.c6bank.com.br/blog/extrato-bancario
- Mercado Pago: https://www.mercadopago.com.br/blog/blog/extrato-historico-transacoes-mercado-pago and https://www.mercadopago.com.br/developers/pt/docs/reports/account-money/report-fields
- PicPay PF: https://meajuda.picpay.com/hc/pt-br/articles/4408499088525-Como-baixar-o-extrato-em-PDF
- PicPay PJ: https://ajudaempresas.picpay.com/hc/pt-br/articles/20394079449371-Como-posso-exportar-o-extrato-do-PicPay-Empresas-diretamente-no-aplicativo
- BB layouts: https://www.bb.com.br/site/pro-seu-negocio/aplicativos-leiautes-de-arquivos/
- BB API Extratos: https://www.bb.com.br/site/developers/api-extratos/

Secondary (third-party guides/parsers; use with the caveats above):
- PhinApp supported banks/formats: https://phinapp.com/docs/pt-BR/imports/bank-statements
- Conta Azul Caixa OFX: https://ajuda.contaazul.com/hc/pt-br/articles/115007757767-Caixa-Econ%C3%B4mica-Federal-como-exportar-o-extrato-em-OFX
- Conta Azul Bradesco CSV: https://ajuda.contaazul.com/hc/pt-br/articles/37830098322317-Extrato-do-Bradesco-como-exportar-em-CSV
- Conta Azul BB CSV: https://ajuda.contaazul.com/hc/pt-br/articles/37835476984973-Extrato-do-Banco-do-Brasil-como-exportar-em-CSV
- Conta Azul Santander OFX: https://ajuda.contaazul.com/hc/pt-br/articles/115007917008-Integra%C3%A7%C3%A3o-banc%C3%A1ria-via-OFX-como-exportar-extrato-em-OFX-do-Santander
- H4money Bradesco OFX: https://www.h4money.com.br/guia/ofx-bradesco
- H4money C6 OFX: https://www.h4money.com.br/guia/ofx-c6
- Categorizei Itaú: https://categorizei.com.br/bancos/itau/
- Categorizei BB: https://categorizei.com.br/bancos/banco-do-brasil/
- Categorizei Mercado Pago: https://categorizei.com.br/bancos/mercado-pago/
- Monuvi Nubank CSV: https://monuvi.com.br/como-baixar-extrato-nubank
- statement-parser fixtures: https://github.com/americofreitasjr/statement-parser
- Nubank/Inter CSV/OFX examples: https://github.com/xassoma/gastos
- PicPay PDF parser/example: https://github.com/BenKefa/Ler_Extrato_Git
- Quinthar FITID instability: http://blog.quinthar.com/2008/12/ofx-fitids-not-as-permanent-as-you.html
- Inter OpenAPI copy: https://github.com/edusouza/inter-pj-cli

Local raw copies used for this report (scratch, not repo):
`/fast/scratch/pixhist/research/raw/` (FEBRABAN, Caixa, Itaú, Bradesco, OFX, BCB,
OFB, bank fixtures, PDFs). No repository file was modified.
