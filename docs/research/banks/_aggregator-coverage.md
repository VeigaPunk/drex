# Aggregator coverage for Pix fields in Brazil — 2026-12-07

**Scope.** Read-only reconnaissance for DREX. For each Open Finance / bank-data aggregator with a developer API in Brazil, this file records: the institutions it can reach through regulated Open Finance and through any other method; whether a Pix transaction carries the `endToEndId`; which party fields it returns; whether it has a new-transaction webhook; whether an individual or small company can open a self-service account; and the published price. Every factual claim carries a source URL; unknowns are in §6.

**Method.** Primary sources only: the vendor's developer portal/API reference, connector catalogue, changelog, pricing page and official OpenAPI/Postman artefacts; the Banco Central Open Finance participant directory for cross-checks. Pages were fetched on 2026-12-07 (UTC 2026-12-08). `curl`/`jq` were used for OpenAPI files and HTML; no repository file was modified. The 8 aggregators are Pluggy, Belvo, Klavi, Celcoin, Openi4Devs, Lina, Iniciador and Tecnospeed PlugBank. Quanto is dead and Trio/Dock/Zoop are not account-data aggregators (see §3.9).

**Definitions.** *Regulated Open Finance* = the institution is a BCB-authorised participant (or operates through one) and the connection uses the Open Finance Brasil consent/API model. *Other method* = direct connector, screen-scraping or "Open Data" API. *E2E* = the Pix `endToEndId`, format `^[ED][0-9]{8}[0-9]{12}[A-Za-z0-9]{11}$`; an institution transaction id is not an E2E unless the institution happens to put the E2E there, which no reviewed vendor documents.

## 0. Five-line answer

1. **No aggregator documents an `endToEndId` on account transactions.** The only `endToEndId`/`end_to_end_id` fields found are in payment flows: Pluggy payment-initiation objects/events, the Belvo Payments API (charges/payment intents) and Celcoin's Pix receiving/payment endpoints. None is in an account transaction schema.
2. **Counterparty name is structured only at Pluggy, Openi4Devs and Tecnospeed.** Belvo, Klavi, Celcoin and Lina have no name field; names must be parsed from `description`/`transactionName` (best effort, often empty).
3. **Counterparty document is broadly available** (`partieCnpjCpf`, `counterparty.document_number`, `payer/receiver.document`), but **Klavi V1.1 deleted it**; Klavi V1 requires the "Plain CPF" report and a contract that allows it.
4. **Counterparty bank is an ISPB only at Pluggy, Celcoin, Openi4Devs and Tecnospeed.** Belvo, Klavi and Lina return a 3-digit COMPE code (`clearing_code` / `partieCompeCode`), which must be mapped to ISPB.
5. **Self-service with a public price exists only at Pluggy (Meu Pluggy, free) and Openi4Devs (from R$ 279,90/month).** Lina advertises a 30-day trial; Belvo, Klavi, Celcoin, Iniciador and Tecnospeed are sales-led; Belvo explicitly excludes personal use.

## 1. Snapshot

| Aggregator | Regulated OF | Institutions reachable | Other methods | E2E field (documented?) | Counterparty name | Document | Bank | New-tx webhook | Self-service | Published price |
|---|---|---|---|---|---|---|---|---|---|---|
| **Pluggy** | yes (ITP) | 142 OF institution/context rows | 22 direct connectors (incl. MeuPluggy, Ethereum, investments) | none; candidates `providerId`, `paymentData.referenceNumber` | yes (`paymentData.payer/receiver.name`) | yes | ISPB + COMPE | `transactions/created` | yes (Meu Pluggy, free) | data from R$ 2.500/mo; payments from R$ 500/mo; 15-day trial |
| **Belvo** | yes (OFDA; ITP per 2022 announcement, not re-verified this wave) | 48 rows / 29 brands | none published for Brazil | none; `internal_identification` is institution id | no | yes | COMPE only | `new_transactions_available` (count) | no (sandbox signup; production sales; personal excluded) | Launch R$ 1.500/mo; Growth custom |
| **Klavi** | yes (IP/ITP) | 70 participants | Open Data API (`institutionType=2`), no public list | none; `transactionId` | no | V1 only; **V1.1 deleted** | COMPE only | report-generated webhooks only | no | not published |
| **Celcoin** | yes (IP; OF iniciador/detentor de contas) | dynamic Open Finance directory; no static list | none documented | none; `transactionId` | no | yes | ISPB (`codeISPB`) | none for account transactions | no | not published; B2B contract |
| **Openi4Devs** | yes via participants (no own licence) | dynamic `GET /v1/connectors`; claims 800+ | Enterprise direct connectors, no list | none; `providerId`/`institutionTransactionId` | yes (`payer/receiver.name`) | yes | ISPB + COMPE | `TRANSACTIONS_CREATED` | yes (console + paid plans) | R$ 279,90 / 629,90 / 839,90; Enterprise from R$ 1.679,80 |
| **Lina** | yes (ITP) | 50+ claimed; dynamic list | none found | none; `transactionId` | no | yes | COMPE only | `account.transactions.updated` (count) | unknown (30-day trial) | not published; 30-day trial |
| **Iniciador** | yes (IP/ITP) | 100+ claimed; no public list | none advertised ("sem scraping") | unknown (login wall) | unknown | unknown | unknown | unknown | no | not published |
| **Tecnospeed** | yes (BCB-accredited per vendor) | 136 in support article (product page says 47+) | none | none; `referenceNumber` | yes (`participantPayer/Receiver.name`) | yes | ISPB + COMPE | statement-processed webhook, not per transaction | no | not published; separate contract |

> **Reading the table.** "Institutions reachable" is the vendor's own list/claim, not proof that every listed institution returns every field. "E2E field (documented?)" is `no` when the schema has no dedicated field and the vendor does not promise that an id is the E2E; `unknown` when the docs could not be read. In the JSON, `pix_e2e_evidence` answers one question: *does the vendor document that a returned field carries the Pix E2E?* — so `no` means "no documented E2E carrier", not "the vendor was not checked" (that is `unknown`). `pix_e2e_field` lists the candidate fields even when the answer is `no`.

## 2. Reach for the major banks

`●` = the brand appears in the vendor's current institution list; `—` = not listed; dynamic = the vendor publishes no static list and resolves the Open Finance directory at runtime. Presence is necessary but not sufficient: it says nothing about whether that connector returns `paymentData`, a counterparty name or a stable transaction id.

| Major bank / PSP | Pluggy | Belvo | Klavi | Tecnospeed | Celcoin / Openi / Lina / Iniciador |
|---|---|---|---|---|---|
| Nubank | ● | ● | ● | ● | dynamic |
| Itaú | ● | ● | ● | ● | dynamic |
| Bradesco | ● | ● | ● | ● | dynamic |
| Santander | ● | ● | ● | ● | dynamic |
| Banco do Brasil | ● | ● | ● | ● | dynamic |
| Caixa | ● | ● | ● | ● | dynamic |
| Inter | ● | — | ● | ● | dynamic |
| C6 Bank | ● | — | ● | ● | dynamic |
| BTG Pactual | ● | ● | ● | ● | dynamic |
| Sicredi | ● | ● | ● | ● | dynamic |
| Sicoob | ● | ● | ● | ● | dynamic |
| PagBank | ● | — | ● | ● | dynamic |
| PicPay | ● | ● | ● | ● | dynamic |
| Mercado Pago | ● | ● | ● | ● | dynamic |
| XP | ● | ● | ● | ● | dynamic |
| Safra | ● | ● | ● | ● | dynamic |
| Banrisul | ● | ● | ● | ● | dynamic |
| Neon | ● | — | ● | ● | dynamic |
| Stone | ● | — | ● | ● | dynamic |
| Banco do Nordeste | ● | ● | ● | ● | dynamic |
| Banco Pan | ● | ● | ● | ● | dynamic |
| BV | ● | ● | ● | ● | dynamic |
| Citi | ● | ● | — | ● | dynamic |
| Porto Bank | ● | — | ● | ● | dynamic |
| RecargaPay | ● | — | ● | ● | dynamic |
| 99Pay | ● | — | ● | ● | dynamic |
| Next | ● | ● | ● | ● | dynamic |
| Unicred | ● | ● | ● | ● | dynamic |
| Digio | ● | ● | ● | ● | dynamic |
| InfinitePay | ● | — | ● | ● | dynamic |

Counts: Pluggy 30/30, Tecnospeed 30/30 (Citi is PJ-only there), Klavi 29/30 (Citi missing), Belvo 21/30. Belvo's missing nine are Inter, C6, PagBank, Neon, Stone, Porto, RecargaPay, 99Pay and InfinitePay. The dynamic vendors may reach all of them through Open Finance, but none publishes a static list; their own claims are 800+ (Openi), 50+ (Lina) and 100+ (Iniciador), and Celcoin describes the directory as "centenas" of institutions. Presence in a list is not field coverage: Pluggy lists C6 Bank (626) but its payment-data row shows `-` for both PIX directions, and Pluggy lists Neon (689) while the same table marks both PIX directions red.

## 3. Per aggregator

### 3.1 Pluggy

**Regulatory status.** Pluggy Brasil Instituição de Pagamento LTDA. (CNPJ 37.943.755/0001-30) describes itself as *"uma instituição regulada pelo Banco Central"* and an ITP ([Meu Pluggy](https://www.pluggy.ai/meu-pluggy), [pricing](https://www.pluggy.ai/precos), consulted 2026-12-07).

**Institutions (regulated OF).** Source: [Open Finance Institutions Coverage](https://docs.pluggy.ai/en/docs/open-finance/institutions-coverage), consulted 2026-12-07; the page has no last-updated stamp. It is a table of 142 institution/context rows; each context (Personal, Business, Investments) is a separate connector. The page says the live list is `GET /connectors?isOpenFinance=true` and that new connectors appear there automatically.

**Institutions (other methods).** Source: [Connectors coverage](https://docs.pluggy.ai/en/docs/connections/connectors-coverage), consulted 2026-12-07. 22 direct connector entries:

- Banco do Brasil Previdência
- Ethereum networks
- Inter
- Mercado Pago
- MeuPluggy
- Wise
- Banco do Brasil Empresas
- Banco do Nordeste do Brasil Empresas
- Banrisul Empresas
- Bradesco Empresas
- Cora
- Efí Bank
- Inter Empresas
- Itaú Empresas
- Santander Empresas
- Avenue
- BTGPactual (214)
- Caixa Previdência
- EQI
- Mercado Bitcoin
- Necton
- XP Investimentos

The same page says the tables describe **direct** connectors. The July/2026 changelog says direct connectors for individuals are being discontinued: *"Bradesco PF and Itaú have already been delisted, and XP is following the same path."* ([changelog #2026.07](https://docs.pluggy.ai/en/changelog#2026.07)). `MeuPluggy` is a proxy connector for the free personal product, not a bank.

**Pix fields.** Endpoint `GET /v2/transactions` (cursor pagination, ≤500 per page) ([transactions](https://docs.pluggy.ai/en/docs/products/transactions)). The transaction object has `id`, `providerId`, `providerCode`, `operationType` (including `PIX`), `status` (`PENDING`/`POSTED`), `type` (`DEBIT`/`CREDIT`), and `paymentData` ([same](https://docs.pluggy.ai/en/docs/products/transactions)).

- `providerId`: *"Provider's identifier for the transaction. Only returned for Open Finance connectors."* It is not documented as the E2E.
- `paymentData.referenceNumber`: *"The identifier for the transaction that is provided by the institution."* The payment-data intro calls these *"reference numbers like PIX Identifier"* but gives no format or E2E guarantee.
- `paymentData.payer` / `receiver`: `name`, `branchNumber`, `accountNumber`, `routingNumber` (COMPE), `routingNumberISPB`, `documentNumber.{type,value}`. Together with Openi4Devs and Tecnospeed, it is one of the three reviewed vendors that return name, document and ISPB in one structured object; among them, Pluggy is the only one with a transaction-level Open Finance API and a per-connector fill table.
- `endToEndId` appears in Pluggy's **payment-initiation** events, not in `/v2/transactions`: the May/2025 changelog says *"Added: New field endToEndId for payment identification in completed scheduled payments"* ([changelog #2025.05](https://docs.pluggy.ai/en/changelog#2025.05)). The `llms-full` text shows `endToEndId` in `scheduled_payment/completed` and `automatic_pix_payment/*` payloads, not in the transaction object.

**Per-institution behaviour (quoted table).** Pluggy publishes a per-connector payment-data coverage table for CPF/CNPJ presence ([Payment Data Open Finance Coverage](https://docs.pluggy.ai/en/docs/open-finance/payment-data), consulted 2026-12-07):

> The following table provides coverage status for CPF/CNPJ counterpart data based on the connector, operation type, and transaction type (DEBIT or CREDIT):
> - 🟢 - counterpart data is present more than 90% of the time
> - 🟠 - counterpart data is present only conditionally (less than 90% of the time)
> - 🔴 - counterpart data is **never** present (0%)
> - (-) - the connector does not return transactions with that operationType

Selected rows (PIX credit / PIX debit):

| Connector | PIX (Cr) | PIX (Dr) |
|---|---|---|
| Itaú (601) | 🟢 | 🟢 |
| Nubank (612) | 🟢 | 🟢 |
| Bradesco (603) | 🟢 | 🟢 |
| Santander (608) | 🟢 | 🟢 |
| Banco do Brasil (611) | 🟢 | 🟢 |
| Caixa (619) | 🟢 | 🟢 |
| BTGPactual (675) | 🟢 | 🟢 |
| Sicredi (661) | 🟢 | 🟢 |
| Sicoob (658) | 🟢 | 🟢 |
| PicPay (651) | 🟢 | 🟢 |
| Mercado Pago (606) | 🟢 | 🟢 |
| XP Banking (602) | 🟢 | 🟢 |
| Safra (629) | 🟢 | 🟢 |
| Banrisul (659) | 🟢 | 🟢 |
| Banco do Nordeste (671) | 🟢 | 🟠 |
| BV PF APP (716) | 🟢 | 🟢 |
| Porto Bank (800) | 🟢 | 🟢 |
| Stone Pagamentos (787) | - | 🟢 |
| Inter (823) | - | 🟢 |
| C6 Bank (626) | - | - |
| Neon (689) | 🔴 | 🔴 |
| Unicred (663) | 🔴 | 🔴 |
| RecargaPay (767) | 🔴 | 🔴 |
| 99Pay (804) | - | 🔴 |

The table measures CPF/CNPJ only; it does not say whether the value is a name or an ISPB. Because `paymentData` is one object, a green cell is evidence that the counterparty block is populated, not proof that `name` is present.

**Changelog evidence on fields.** June/2026: *"Open Finance: new counterparty code on transactions — Account transactions now return the ISPB code of the counterparty institution and an additional description for transactions classified as 'other'."* ([changelog #2026.06](https://docs.pluggy.ai/en/changelog#2026.06)). July/2026 adds a **Celcoin Baas** Open Finance connector for individuals (BETA) and six payment-only connectors; it does not add an E2E field to account transactions ([changelog #2026.07](https://docs.pluggy.ai/en/changelog#2026.07)).

**Meu Pluggy.** The free personal path is real and self-service: *"Grátis, self-service e sem prazo para expirar"*, up to 5 active connections of the same holder, 24-hour refresh, API access, no commercial use ([Meu Pluggy](https://www.pluggy.ai/meu-pluggy), [docs guide](https://docs.pluggy.ai/en/docs/guides/meu-pluggy-personal-use)). The connectors-coverage table marks `MeuPluggy` Payment Data as 🟢 ([connectors coverage](https://docs.pluggy.ai/en/docs/connections/connectors-coverage)). This partially closes the prior gap "does Meu Pluggy return paymentData?" — the connector-level flag is green, but Pluggy publishes no Pix-specific fill table for it, so the actual name/document/ISPB fill rate is still unknown.

**Webhook.** `transactions/created` (payload carries `createdTransactionsLink`), `transactions/updated` (batched ids, up to 400 per event as of 2026) and `transactions/deleted` ([transactions](https://docs.pluggy.ai/en/docs/products/transactions)).

**Price.** Data from R$ 2.500/month for up to 500 active connections; Payments from R$ 500/month; 15-day production trial; sandbox free ([pricing](https://www.pluggy.ai/precos), consulted 2026-12-07).

**DREX implication.** Use `providerId` (OF) as the external transaction id for the unconfirmed-entry key; try `paymentData.referenceNumber` only as a candidate E2E and validate the pattern. Do not treat either as E2E. The `paymentData` object is the best single source of name + document + ISPB among the reviewed vendors, but its fill rate is connector-specific (table above).

### 3.2 Belvo

**Institutions.** Source: [Available Institutions (OFDA)](https://developers.belvo.com/products/aggregation_brazil/aggregation-brazil-institutions), consulted 2026-12-07; no last-updated stamp. The Brazil table has 48 institution/context rows and 29 unique brands:

| # | Institution | # | Institution | # | Institution |
|---|---|---|---|---|---|
| 1 | BS2 | 2 | BTG | 3 | BTG Empresas |
| 4 | Banco BMG | 5 | Banco BV | 6 | Banco Pan |
| 7 | Banco do Brasil | 8 | Banco do Nordeste | 9 | Banrisul |
| 10 | Bradesco | 11 | Bradesco Card | 12 | Caixa |
| 13 | Citi | 14 | Digio | 15 | Digio (Uber) |
| 16 | Itaucard | 17 | Itaú | 18 | Mercado Pago |
| 19 | Next | 20 | Nubank | 21 | PicPay |
| 22 | Safra | 23 | Safrapay | 24 | Santander |
| 25 | Santander Card | 26 | Sicoob | 27 | Sicredi |
| 28 | Unicred | 29 | XP |  |  |

All are OFDA (Open Finance Data Aggregation) in Brazil; the current page publishes no non-OF Brazil institution list. BETA rows: Banco BMG, Banco BV, Banco do Nordeste, Banrisul, Bradesco Card, BS2, Citi, Digio, Digio (Uber), Safrapay, Unicred, XP business. Belvo warns that BETA institutions *"may result in: failure to create consent; incomplete data for all resources; data returned may be of reduced quality."*

**Pix fields.** `GET /api/transactions/?link={link_id}`; the `TransactionOpenFinanceBrazil` schema has `id`, `internal_identification`, `account`, `value_date`, `transacted_at`, `amount`, `currency`, `description`, `type` (`INFLOW`/`OUTFLOW`), `status`, `operation_type`, `counterparty` ([schema](https://developers.belvo.com/_bundle/@l10n/pt-BR/apis/BelvoOpenApiSpec.json?download), [reference](https://developers.belvo.com/pt-br/apis/belvoopenapispec/transactions/transactionopenfinancebrazil)).

- `internal_identification`: *"A identificação interna da instituição para a transação."* Non-nullable; example `TXpRMU9UQTROMWhZV2xSU1FUazJSMDl`, not an E2E pattern. This is the field to use as the external id.
- `counterparty`: *"Informações sobre a outra parte desta transação, se disponível."* Fields: `type` (`INDIVIDUAL`/`COMPANY`), `document_number`, `clearing_code` (COMPE, 3 digits), `agency`, `number`, `check_digit`. **No name field.**
- `end_to_end_id`: exists in Belvo's Payments API schemas (`PaymentMethodInformationBodyOfpi`, `PaymentMethodInformationPixKeysConfirmed`, `ChargeV2`) with the description *"Um ID único para a transação no sistema de pagamento PIX do Brasil."* It is **not** part of `TransactionOpenFinanceBrazil`; the 1.8 MB OpenAPI has no `end_to_end` match inside the account-transaction schema. Belvo Payments is a payment-initiation product; DREX's account-ingest path does not get this field.

**Per-institution behaviour (quoted).** The same schema warns:

> A Belvo identificou as seguintes instituições como não cumprindo a regulamentação e levantou a questão com os reguladores: Bradesco, Itau e Sicoob.

This is about `transacted_at`: those institutions may not provide the exact time, and it is set to `00:00:00.000Z`. The BETA list above is the only other per-institution quality signal published; Belvo does not publish a per-institution counterparty fill table.

**Webhook.** `webhook_type=TRANSACTIONS`; `new_transactions_available` carries only the number of new transactions found since the last event, then the client must fetch them. `transactions_updated` carries the changed ids; `transactions_deleted` carries deleted ids; `historical_update` marks the first load ([aggregation webhooks](https://developers.belvo.com/developer_resources/resources-webhooks-aggregation), consulted 2026-12-07).

**Price/self-service.** Sandbox is free and self-signup; production requires a paid plan and Belvo's onboarding. Launch is R$ 1.500/month; Growth is custom; the page says *"O plano Launch é exclusivo para instituições de crédito, bancos, pagamentos e fintechs, proptech e mercado imobiliário e telecom. Demais segmentos e uso pessoal não são atendidos."* ([pricing](https://belvo.com/pt-br/planos-precos/), consulted 2026-12-07).

**DREX implication.** `internal_identification` is the only external id; no E2E. The counterparty block gives document and COMPE but no name and no ISPB; parse `description` for a name only as best effort, map COMPE→ISPB. Belvo covers 21/30 of the major-bank matrix, missing Inter, C6, PagBank, Neon, Stone, Porto, RecargaPay, 99Pay and InfinitePay.

### 3.3 Klavi

**Regulatory status.** Klavi Instituição de Pagamento e Gestão de Dados Ltda. (CNPJ 44.459.799/0001-54) is *"instituição de pagamento autorizada a funcionar pelo Banco Central do Brasil ... participante do arranjo Pix e do Open Finance na modalidade de iniciadora de transações de pagamento (ITP)"* ([Termos de Uso IP](https://klavi.ai/termos-de-uso-ip), consulted 2026-12-07). It is not a financial institution and does not hold funds.

**Institutions.** Source: [Participant Institutions](https://docs.klavi.ai/connect/participant-institutions), HTTP `Last-Modified: 2026-12-07`; 70 rows. The page warns: *"The number of participating institutions mentioned above will increase or decrease depending on their own participation in Open Finance and Klavi's support."* The release history records *"2025-11-24 fixed Participant Institutions codes"* and *"2025-07-22 Added Neon, Banco Inter PF, Banco Inter PJ, Pagbank, C6 Bank, 99Pay, Banco Mercantil, Midway, BRB ... and Banco Master"* ([release history](https://docs.klavi.ai/connect/release-history)).

| # | Institution | # | Institution | # | Institution |
|---|---|---|---|---|---|
| 1 | Banco do Brasil | 2 | Banco Santander Pessoa Física | 3 | CAIXA |
| 4 | Itaú | 5 | Bradesco Pessoa Física | 6 | Nubank |
| 7 | Mercado Pago | 8 | PicPay | 9 | Banco Santander Pessoa Jurídica |
| 10 | Bradesco Pessoa Jurídica | 11 | PicPay Negócios | 12 | Ágora Investimentos |
| 13 | Banco Bmg S.A | 14 | banco Digio | 15 | Banco do Nordeste do Brasil S.A. |
| 16 | Banco PAN | 17 | Banco Paulista | 18 | Banco XP S.A. |
| 19 | Banrisul | 20 | BTG Banking | 21 | BTG Empresas |
| 22 | BTG Investimentos | 23 | Investimentos BB | 24 | Íon |
| 25 | next | 26 | Safra Empresas | 27 | Safra Financeira |
| 28 | Safra PF | 29 | SafraPay | 30 | Sicoob |
| 31 | Sicredi | 32 | Uber Conta by Digio | 33 | Unicred |
| 34 | Woop | 35 | Banco BV Private | 36 | Méliuz |
| 37 | Banco XP S.A. - Rico | 38 | Banco BV Corporate | 39 | XP Empresas |
| 40 | BV Pessoa Física | 41 | Bradescard | 42 | CAIXA Tem |
| 43 | Getnet | 44 | CIELO | 45 | InfinitePay |
| 46 | STONE PAGAMENTOS S.A. | 47 | Neon | 48 | Banco Inter Dados PF |
| 49 | Banco Inter PJ | 50 | PagBank | 51 | C6 Bank |
| 52 | 99Pay | 53 | Banco Mercantil | 54 | Midway |
| 55 | BRB - Banco de Brasilia SA | 56 | CAIXA - clientes sem conta | 57 | Crefisa |
| 58 | DOCK | 59 | Cartão Carrefour | 60 | Banco Sofisa S.A. |
| 61 | Shopee | 62 | Contabilizei | 63 | Cartão Atacadão |
| 64 | Cartão Sam´s Club | 65 | Santander Cartões Pessoa Física | 66 | Credicard |
| 67 | Santander Cartões Pessoa Jurídica | 68 | Porto Bank | 69 | Itaú Empresas |
| 70 | RecargaPay |  |  |  |  |

Klavi also offers an **Open Data API**: `GET /data/v1/links/institutions` returns `institutionType` *"1: Open finance 2: Open data"* and `availableResources` ([Get Institution List](https://docs.klavi.ai/connect/get-institution-list)). No separate public list of Open Data-only institutions was found; the 70-row table is the Open Finance Link list.

**Pix fields.** Klavi is a report product, not a per-transaction REST endpoint: `POST /data/v1/personal/institution-data` (or business) requests a report; transactions arrive in `checkingAccounts[].transactionDetails[]` ([API Only](https://docs.klavi.ai/connect/api-only)). Fields include `transactionId`, `completedAuthorisedPaymentType`, `creditDebitType`, `transactionAmount.{amount,currency}`, `transactionDateTime`, `transactionName`, `partiePersonType`, `partieCompeCode`, `partieBranchCode`, `partieNumber`, `partieCheckDigit`, `type` ([V1.1](https://docs.klavi.ai/connect/YnXR-v11)).

**The V1/V1.1 difference is decisive.** The version table says V1 is the **Plain CPF** grouping, whose reports return *"sensitive information appearing unencrypted"*; V1.1 (2024/04/25) is the **CPF encoded** grouping and its changelog says:

> Change `productVersion` value from `V1` to `V1.1`
> Delete key `partieCnpjCpf` from `transactionDetails` object
> Encode the `enquiryCpf` value according to AES

([checking_account versions](https://docs.klavi.ai/connect/checkingaccount)). Therefore current V1.1 has **no counterparty CPF/CNPJ**; V1 has it but requires the Plain CPF report/contract. Neither version has a counterparty name, a `codeISPB` or an E2E. `transactionId` is the Open Finance institution id (example `TXpRMU9UQTROMWhZV2xSU1FUazJSMDl`), not an E2E.

**Webhook.** Report-level webhooks (`product_generated_success`, report start/fail/complete) and consent/link events; there is no per-transaction "new Pix" push. The report is delivered to `productsCallbackURL` or fetched from the Console ([Product Webhooks](https://docs.klavi.ai/connect/product-webhooks), [API Events](https://docs.klavi.ai/connect/api-events)).

**Price/self-service.** No public price. API Only says to contact Klavi business personnel for sandbox credentials "until you are ready to upgrade to a paid plan with live financial institutions and real customers" ([API Only](https://docs.klavi.ai/connect/api-only)). Sandbox/testing/production are separate environments with their own credentials; the FAQ says Klavi reviews each environment request ([FAQ](https://docs.klavi.ai/connect/faq)).

**DREX implication.** Current V1.1 is unusable as a counterparty-document source. V1 is usable only if the contract permits Plain CPF; even then there is no name/ISPB/E2E, and the report model means polling for new transactions. Klavi covers 29/30 major banks but has the weakest field set for DREX.

### 3.4 Celcoin

**Regulatory status.** Celcoin's home page says *"Iniciador e detentor de contas de Open Finance e Participante Direto do Pix"* and *"Licença do Banco Central (BC) para atuar como Instituição de Pagamento"* ([home](https://www.celcoin.com.br/), consulted 2026-12-07).

**Institutions.** Celcoin does not publish a static connector list. Its docs describe the **Open Finance Brasil participant directory** as the source and expose `GET /baas/v1/open/itp/participants/brands` (paginated; filters `search`, `apiFamilyType`, `flags=pf|pj`, `priorityIds`) ([Marcas no Open Finance](https://developers.celcoin.com.br/docs/marcas-no-open-finance), [Listar marcas](https://developers.celcoin.com.br/docs/listar-marcas-no-open-finance), updated 2026-07-31; [API reference](https://developers.celcoin.com.br/reference/get_open-keys-itp-api-v2-participants-brands)). The list is explicitly dynamic: *"A lista de marcas participantes é dinâmica, devendo sempre ser consultada por meio do endpoint..."*.

Official directory cross-check on 2026-12-07: 105 active organisations, 213 active brands, 137 brands with an active `accounts` API ([BCB participants](https://data.directory.openbankingbrasil.org.br/participants)). Celcoin's consent/contract determines which are usable. No non-OF bank-data method is documented (Brick Bank is Open Finance infrastructure, not a scraper) ([Brick Bank](https://developers.celcoin.com.br/docs/sobre-o-bricks)).

**Pix fields.** `GET /baas/v1/open/dat/accounts/{accountId}/transactions` (and `/transactions-current`). Fields: `transactionId`, `completedAuthorisedPaymentType`, `creditDebitType`, `transactionName`, `type`, `typeAdditionalInfo`, `transactionAmount.{amount,currency}`, `transactionDateTime`, `partieCnpjCpf`, `partiePersonType`, `partieCompeCode`, `partieBranchCode`, `partieNumber`, `partieCheckDigit`, `codeISPB` ([Accounts API](https://developers.celcoin.com.br/docs/accounts), consulted 2026-12-07).

> `data[].codeISPB`: "Código ISPB da instituição contraparte. Para `CREDITO`: ISPB da instituição de origem dos recursos. Para `DEBITO`: ISPB da instituição de destino. Obrigatório quando existir informação de contraparte."

> `data[].partieCnpjCpf`: "CPF ou CNPJ da contraparte (pagador ou recebedor), sem formatação. A partir de 02/05/23, obrigatório para transações de pagamento (IN BCB nº 371)."

There is no `partieName` and no `endToEndId` in the account transaction. `transactionId` is the institution id; `completedAuthorisedPaymentType` is `TRANSACAO_EFETIVADA` (id immutable), `LANCAMENTO_FUTURO` or `TRANSACAO_PROCESSANDO` (id may change) — ingest only settled rows for a stable unconfirmed-entry key.

**Where `endToEndId` does appear.** Only in Celcoin's own Pix receiving/payment APIs: e.g. *"Consulta o status de qualquer recebimento Pix, através do endtoEndId..."* and *"Gerar endToEndId para iniciar um pagamento"* ([llms index](https://developers.celcoin.com.br/llms.txt)). These are Celcoin's merchant/Pix flows, not the Open Finance account-data API.

**Webhook.** No account-transaction-level webhook was found; the documented webhooks are for Pix cash-in/out, ITP, consent/BaaS and cards. The Open Finance data connector must poll `/transactions` or `/transactions-current` ([llms.txt](https://developers.celcoin.com.br/llms.txt)).

**Price/self-service.** No public price; B2B contract. Sandbox credentials: *"basta solicitá-las ao seu vendedor ou para o nosso time de suporte ... informando o seu CNPJ, Razão Social e quais produtos deseja testar."* Production credentials and mTLS are sent after homologation and contractual steps ([credentials](https://developers.celcoin.com.br/docs/obtendo-acesso-%C3%A0s-apis), updated 2026-11-23). An individual cannot self-serve.

**DREX implication.** Best OF-native schema among the reviewed vendors: `codeISPB` plus `partieCnpjCpf`, no name. `transactionId` only stable for `TRANSACAO_EFETIVADA`; filter future/processing rows. No new-transaction webhook means scheduled polling and operational-limit handling.

### 3.5 Openi4Devs (Openi / GARGO TECH S.A.)

**Institutions.** No static list. `GET /v1/connectors` lists connectors with `id`, `name`, `type` (`PERSONAL_BANK`, `BUSINESS_BANK`, `INVESTMENT`, `CREDIT_CARD`), `imageUrl`, `institutionUrl`, `rules`, `products`, `health`; unauthenticated requests return `401` ([List Connectors](https://developer.openi.com.br/docs/openfinance/connectors/list-connectors), [overview](https://developer.openi.com.br/docs/openfinance/connectors/overview)). The product page claims *"Mais de 800 instituições participantes do Open Finance. A lista atualizada, com os produtos de cada uma, vem do endpoint de conectores."* ([API Open Finance](https://openi4devs.com.br/api-open-finance), consulted 2026-12-07). That count is **not reproduced** by the official directory (213 active brands, 137 with accounts API on 2026-12-07), so treat 800+ as a marketing claim. The Enterprise plan adds *"Conectores diretos incluídos, conforme cobertura contratada"* but publishes no list ([pricing](https://openi4devs.com.br/precos)).

Openi states it is a technology company and **does not claim its own BCB authorisation**: *"A Openi é uma empresa de tecnologia e não afirma autorização própria do Banco Central. A operação de Open Finance acontece conforme o escopo contratado..."* ([product page](https://openi4devs.com.br/api-open-finance)).

**Pix fields.** `GET /v1/items/:itemId/accounts/:accountId/transactions`; fields: `id`, `accountId`, `providerId` (nullable), `institutionTransactionId` (nullable), `category`, `description`, `descriptionRaw`, `status` (`PENDING`/`POSTED`), `type` (`CREDIT`/`DEBIT`), `amount` (string), `amountInCurrency`, `currency`, `operationType` (including `PIX`), `payer`, `receiver`, `paymentMethod`, `reason`, `transactionAt`, `balanceAfter`, `createdAt`, `updatedAt` ([list transactions](https://developer.openi.com.br/docs/openfinance/bank-account/list-transactions)).

> `institutionTransactionId`: "ID da transação na própria instituição, ou `null` quando a fonte não informa. Estável entre reconexões só quando a instituição o mantém: use-o para deduplicar depois que o usuário reconecta, mas não o trate como garantido."

`payer`/`receiver`: `name`, `accountNumber`, `branchNumber`, `routingNumber` (COMPE), `routingNumberIspb`, `documentType`, `document`. The product page summarises: *"payer e receiver com nome, CPF ou CNPJ, agência, conta e ISPB, quando a instituição informa."* There is no `endToEndId`; `providerId` and `institutionTransactionId` are provider/institution ids, not documented as E2E.

**Per-institution behaviour.** No coverage table. The only per-institution signal is `health.status` (`online`/`unstable`/`offline`) and `health.stage` (`beta`); the docs warn that `null` health means the source does not report it, not that it is online ([overview](https://developer.openi.com.br/docs/openfinance/connectors/overview)). Fill rates for `payer`/`receiver` depend on the institution.

**Webhook.** `TRANSACTIONS_CREATED`, `TRANSACTIONS_UPDATED`, `TRANSACTIONS_DELETED`; envelope `{id,event,createdAt,data}`; retries at 5 min, 30 min, 1 h, 3 h, 8 h, 12 h; `TRANSACTIONS_CREATED` tells the client to fetch the new `transactionIds` ([receiving webhooks](https://developer.openi.com.br/docs/openfinance/webhooks/receiving-webhooks)).

**Price/self-service.** Console at `of-console.openi.com.br`; new accounts get a Sandbox application and `of_test_` keys; production is a paid plan ([authentication](https://developer.openi.com.br/docs/openfinance/autenticacao)). Plans: Inicial R$ 279,90/month (5 active consents; R$ 5,00 each extra), Profissional R$ 629,90 (50; R$ 4,00), Premium R$ 839,90 (250; R$ 2,00), Enterprise from R$ 1.679,80; 7-day trial; marked "Uso comercial" ([pricing](https://openi4devs.com.br/precos), consulted 2026-12-07). Personal/non-commercial self-hosting eligibility is not stated.

**DREX implication.** The best self-service paid option and the only one with structured name + document + ISPB besides Pluggy. `institutionTransactionId` is not guaranteed stable across reconnections, so DREX must key unconfirmed entries carefully and prefer `id`/provider id plus attributes for dedupe. No E2E.

### 3.6 Lina (Data Link)

**Regulatory status.** LINA INSTITUIÇÃO DE PAGAMENTO S.A. (CNPJ 37.663.090/0001-00) is *"uma instituição de pagamento autorizada a funcionar pelo Banco Central do Brasil, na modalidade de Iniciadora de Transação de Pagamento (ITP)"*; the company history says BCB authorised it as ITP in 2023 and to offer Pix in 2024 ([Quem somos](https://linaopenx.com.br/quem-somos), consulted 2026-12-07).

**Institutions.** Public Data Link page claims *"mais de 50 instituições"* ([Data Link](https://linaopenx.com.br/data-link), consulted 2026-12-07). The docs expose a **dynamic** "Instituições participantes" endpoint that *"Retorna a lista de instituições financeiras participantes do Open Finance Brasil disponíveis para iniciar um fluxo de consentimento"*, with each institution's authorisation servers and API resources ([reference](https://lina-itp.readme.io/reference/listinstitutions), page updated 2026-05-20). No static list is published; no non-OF list was found.

**Pix fields.** `GET /api/v1/users/{user_id}/accounts/{account_id}/transactions`; fields: `transactionId`, `completedAuthorisedPaymentType`, `creditDebitType`, `transactionName`, `type` (including `PIX`), `transactionAmount.{amount,currency}`, `transactionDateTime`, `partieCnpjCpf`, `partiePersonType`, `partieCompeCode`, `partieBranchCode`, `partieNumber`, `partieCheckDigit` ([get account transactions](https://lina-itp.readme.io/reference/getaccounttransactions)). Example `transactionId` is `TXN-001-20240909`; no `endToEndId`, no `partieName`, no `codeISPB`. The bank is only a COMPE (`partieCompeCode`, e.g. `341`).

**Webhook.** `account.transactions.updated` with `{accountId, userId, newTransactionsCount}`; it is a count notification, then the client fetches. Other events include consent lifecycle and `account.balance.updated` ([events catalogue](https://lina-itp.readme.io/reference/catalogo-de-eventos)).

**Price/self-service.** No public price; the trial page says *"Experimente gratuitamente por 30 dias"* for the APIs ([trial](https://linaopenx.com.br/trial), consulted 2026-12-07). Whether the trial is fully self-service and whether production is sales-led were not confirmed; the Data Link page funnels to "Fale com um especialista".

**DREX implication.** OF-native fields but no name/ISPB/E2E; map COMPE→ISPB. The count-only webhook is enough for incremental sync. Exact institution coverage and price remain unknown.

### 3.7 Iniciador

**Regulatory status.** Iniciador Instituição de Pagamento Ltda. (CNPJ 44.471.172/0001-19) states: *"Somos uma Instituição de Pagamento autorizada pelo Banco Central que oferece serviços de iniciação de pagamento e compartilhamento de dados via Open Finance..."* ([legal](https://iniciador.com.br/legal), consulted 2026-12-07).

**Institutions.** Public Dados Bancários page claims *"100+ Instituições conectadas com uma integração"*, 12 months of transaction history, real-time consented data and *"Sem scraping, sem PDF, sem digitação"* ([Dados Bancários](https://iniciador.com.br/produtos/dados-bancarios), consulted 2026-12-07). It says the data is *"No padrão Open Finance"*, but no institution list is published. `docs.iniciador.com.br` redirects to `accounts.iniciador.com.br/sign-in` (Clerk); a direct fetch is stopped by the login wall ([docs](https://docs.iniciador.com.br/)). The legal page describes Iniciador as an IP authorised by the BCB for payment initiation and data sharing ([legal](https://iniciador.com.br/legal)).

**Pix fields.** **Unknown.** No public endpoint, transaction schema, `transactionId` semantics, `partieCnpjCpf`, `codeISPB` or `endToEndId` could be verified. The docs login is the blocker; this is not evidence that the fields are absent.

**Webhook/price/self-service.** No public transaction webhook, sandbox or price. The docs portal has a sign-up link, but API access is sales-led; `/precos` returns 404. Mark `unknown` for the webhook and `no` for self-service production access.

**DREX implication.** Cannot be implemented from public information. Obtain docs/sandbox access before considering it; if its schema follows Open Finance, expect `transactionId`/`partieCnpjCpf`/`partieCompeCode`, but that is an inference, not evidence.

### 3.8 Tecnospeed PlugBank (Extrato Open Finance)

**Institutions.** Support article *"Bancos Disponíveis para Extratos Open Finance"*, updated 2026-10-15, lists **136 institutions** (128 PF, 68 PJ) with COMPE/PF-PJ flags ([article](https://atendimento.tecnospeed.com.br/hc/pt-br/articles/35369165374871-Bancos-Dispon%C3%ADveis-para-Extratos-Open-Finance)). The product page still says *"47+ bancos habilitados"* (44 PF, 36 PJ) ([product page](https://tecnospeed.com.br/plugbank/api-open-finance/), consulted 2026-12-07). The two sources disagree; the 136-name list is reproduced below and the discrepancy is in §6.

| # | Institution | # | Institution | # | Institution |
|---|---|---|---|---|---|
| 1 | 6P Bank | 2 | 99Pay | 3 | Ágora Investimentos |
| 4 | Apex | 5 | ASA | 6 | Atlanta |
| 7 | Axiis Bank | 8 | Banco Bmg | 9 | Banco BRB |
| 10 | Banco Digio | 11 | Banco do Brasil | 12 | Banco do Nordeste do Brasil |
| 13 | Banco Guanabara | 14 | Banco Master | 15 | Banco Mercantil |
| 16 | Banco PAN | 17 | Banco Sofisa | 18 | Banrisul |
| 19 | BPO Bank | 20 | Bradescard | 21 | Bradesco |
| 22 | BTGPactual | 23 | BTGPactual Investimentos | 24 | BV - Corporate |
| 25 | BV - Pessoa Física - APP | 26 | BV - Pessoa Física - Web | 27 | BV - Private |
| 28 | C6 Bank | 29 | Caixa Econômica Federal | 30 | Caixa Tem |
| 31 | Cartão Atacadão | 32 | Cartão Carrefour | 33 | Cartão Sam's Club |
| 34 | CEAPE BANK | 35 | Celcoin Baas | 36 | Cielo |
| 37 | Citi | 38 | Concept | 39 | Conta Bemol |
| 40 | Conta Universal | 41 | CRB Money | 42 | Crefisa |
| 43 | Dezbrazil | 44 | DMX | 45 | Ease Bankly |
| 46 | Ella Bank | 47 | EMCASH | 48 | ESBank |
| 49 | Exclusive | 50 | Fixxbank | 51 | Genius |
| 52 | Giffty | 53 | Gift Premium | 54 | Glorya |
| 55 | GoalBox | 56 | Gold Pass | 57 | GS3 |
| 58 | H+ plus | 59 | HausBank | 60 | Health Cash |
| 61 | Hiperbanco | 62 | Hyak Bank | 63 | Ibanx |
| 64 | iHold | 65 | IlevaCard | 66 | Imobi Bank |
| 67 | Incentivale | 68 | InfinitePay | 69 | Inova |
| 70 | Inter | 71 | Itaú | 72 | Itaú BBA |
| 73 | Itaú Emps | 74 | JoyCard | 75 | Lemon |
| 76 | Lothus | 77 | Mais Todos | 78 | Mark Up |
| 79 | Meirelles | 80 | Méliuz | 81 | Mercado Pago |
| 82 | Meu Premio | 83 | Meu Premio 360 | 84 | Midway |
| 85 | Moovi | 86 | MOTTU | 87 | Multipremium |
| 88 | Necton | 89 | Neon | 90 | Next |
| 91 | Nitybank | 92 | Nubank | 93 | Omnion |
| 94 | Onn Marketing | 95 | Ovni | 96 | P2x |
| 97 | PagBank | 98 | Pague Veloz Serasa | 99 | PayCard |
| 100 | PicPay | 101 | Player's Bank | 102 | Pocket |
| 103 | Porto Bank | 104 | POWPAY | 105 | Prix |
| 106 | Pulse | 107 | QI SCD | 108 | Rapidium Bank |
| 109 | RecargaPay | 110 | Rede Celcoin | 111 | RelacionaMais |
| 112 | Resolve Bank | 113 | Rhiza Bank | 114 | Safra |
| 115 | Safra Financeira | 116 | SafraPay | 117 | Santander |
| 118 | Santander Cartões | 119 | SEMEC BANK | 120 | Sicoob |
| 121 | Sicredi | 122 | Simpbank | 123 | Smart |
| 124 | Snob Bank | 125 | Spin | 126 | Stone Pagamentos |
| 127 | Suppero | 128 | Tokpay | 129 | Toro Investimentos |
| 130 | Uber Conta by Digio | 131 | Unicred | 132 | Unique |
| 133 | Uze | 134 | Won Bank | 135 | Woop |
| 136 | XP Banking |  |  |  |  |

**Pix fields.** Two-step API: `POST /api/v1/statement/openfinance` creates a protocol, then `GET /api/v1/statement/openfinance/{uniqueId}` returns the statement. Transaction fields: `transactionId`, `transactionType`, `code`, `amount`, `date`, `sequence`, `description`, `fitid` (always null for Open Finance), `name`, `category`, `currencyCode`, `operationType`, `status`, `paymentName`, `paymentMethod`, `paymentBarcode`, `paymentBaseAmount`, `paymentDigitableLine`, `paymentDiscountAmount`, `paymentInterestAmount`, `paymentPenaltyAmount`, `participantPayer`, `participantReceiver`, `referenceNumber` ([OpenAPI](https://docs.pagamentobancario.com.br/api.json), path `/api/v1/statement/openfinance/{uniqueId}`).

`participantPayer` / `participantReceiver` contain `name`, `branchNumber`, `accountNumber`, `routingNumber` (COMPE), `routingNumberISPB` and `documentNumber.{type,value}` — so Tecnospeed is the third vendor with structured name + document + ISPB. The docs say these are *"conforme informados pela instituição"* and are null/omitted when the institution does not inform the counterparty. `referenceNumber` is *"Número de referência do pagamento, informado pela instituição"*; there is **no `endToEndId`** in the published OpenAPI (0 occurrences of `endToEnd`/`end_to_end` in `api.json`).

**Webhook.** A webhook can be configured via `POST /api/v1/notification` with events including `STATEMENT_OPENFINANCE`, `STATEMENT_OPENFINANCE_PROCESSED`, `STATEMENT_OPENFINANCE_REVOKED`, `STATEMENT_OPENFINANCE_UPDATED`; this notifies that a statement protocol is ready, not that a new Pix arrived. The client then fetches the protocol ([OpenAPI notification](https://docs.pagamentobancario.com.br/api.json)).

**Price/self-service.** No public price; the Extrato Open Finance API *"demanda um contrato comercial a parte"* and credentials are released after acquisition ([first steps](https://atendimento.tecnospeed.com.br/hc/pt-br/articles/35067267960343-Comece-por-aqui-Primeiros-passos-com-a-API-de-Extrato-via-Open-Finance-da-Tecnospeed), updated 2025-10-16). No self-service.

**DREX implication.** Broad 136-bank coverage and name/document/ISPB in one schema, but statement/protocol polling, no E2E, and the 47-vs-136 discrepancy must be resolved before relying on coverage. `fitid` is always null for Open Finance; use `transactionId`.

### 3.9 Others checked

- **Quanto** — defunct. 2024 reporting described it as dormant/seeking a sale; the site is a placeholder; no API docs/pricing ([site](https://www.quanto.com.br/)). Do not use.
- **Finnet** — B2B multibank/ERP connectivity and ITP; claims 120+ institutions and an Open Finance/Open Banking API. Its docs (`openbanking-docs.finnet.com.br/homol/docs`) are login-gated and were not assessed in this wave ([conectividade](https://finnet.com.br/conectividade)). A candidate for a later wave, not a confirmed aggregator here.
- **Trio** — a banking/payments platform (BCB-authorised, ISPB 49931906), not external account-data aggregation; its `GET /v2/institutions` is a Pix participant list ([docs](https://docs.trio.com.br/)). Excluded.
- **Dock / Zoop / Bankly** — BaaS/payments platforms, not account-data aggregators; Dock's Open Finance data case uses Belvo for aggregation ([Belvo case](https://belvo.com/pt-br/blog/dados-open-finance-analise-credito-dock/)). Excluded.
- **Plaid / Salt Edge / Tink / TrueLayer** — international aggregators that appear in third-party Brazil trackers, but no Brazil-specific official coverage page or Pix field documentation was found in this wave; not assessed. Do not assume Brazil coverage.

## 4. Cross-cutting findings

**4.1 E2E is absent from every account-transaction schema.** The reviewed schemas have `transactionId`, `internal_identification`, `providerId`, `institutionTransactionId` or `referenceNumber`, but none documents that the value is the Pix `endToEndId` or guarantees its format. The only `endToEndId`/`end_to_end_id` fields are in payment-initiation objects/events (Pluggy scheduled/automatic Pix; Belvo Payments API charges). This matches the official Open Finance Accounts API, which has no `endToEndId` field. DREX must treat aggregator rows as **unconfirmed entries** keyed by the institution transaction id, as the current contract does, and confirm them later from a receipt, the BCB webhook or a canonical push.

**4.2 Counterparty identity is uneven.** Name is structured at Pluggy, Openi4Devs and Tecnospeed. Document is structured at all except Klavi V1.1. Bank is an ISPB at Pluggy, Celcoin, Openi4Devs and Tecnospeed; Belvo, Klavi and Lina only give a COMPE code, so DREX needs a COMPE→ISPB table. No vendor returns a Pix key or `txid`; none returns a refund marker (`rtrId`) on account transactions.

**4.3 Institution coverage is static only at Pluggy, Belvo, Klavi and Tecnospeed.** Celcoin, Openi, Lina and Iniciador resolve the live Open Finance directory and publish no static subset. A static list is a snapshot, not a guarantee: Pluggy has 142 rows, Tecnospeed 136 (or 47, depending on the page), Klavi 70 and Belvo 29, against 213 active brands / 137 with an accounts API in the official directory on 2026-12-07. Presence in a list does not prove the connector returns `paymentData`.

**4.4 Status enums differ and settle semantics matter.** Pluggy and Openi use `PENDING`/`POSTED`; Belvo uses `PENDING`/`PROCESSED`/`UNCATEGORIZED` (deprecated); Celcoin/Lina/Klavi use `completedAuthorisedPaymentType` = `TRANSACAO_EFETIVADA`/`LANCAMENTO_FUTURO`/`TRANSACAO_PROCESSANDO`. Ingest only settled rows: Celcoin documents that `transactionId` is immutable only for `TRANSACAO_EFETIVADA`, so future/processing rows can break an append-only key.

**4.5 Self-service is rare.** Only Pluggy (Meu Pluggy, free) and Openi4Devs (console + paid plans) let an individual/small company start today without sales. Belvo, Klavi, Celcoin, Iniciador and Tecnospeed require a contract; Belvo excludes personal use; Klavi's sandbox credentials are issued by its team; Celcoin requires a CNPJ and homologation. Lina advertises a 30-day trial but the signup path was not confirmed.

**4.6 Webhooks are count/id notifications, not full transactions.** Pluggy sends a link/ids, Belvo sends a count or ids, Openi sends ids, Lina sends a count, Tecnospeed notifies a processed statement. None pushes the full transaction payload with an E2E. A sync loop is still required.

## 5. What this means for DREX

| DREX need | Best available aggregator field | Caveat |
|---|---|---|
| E2E id | none | Use aggregator transaction id for the unconfirmed-entry key; never mint an E2E. |
| Direction | Pluggy `type`; Celcoin/Lina/Klavi `creditDebitType`; Belvo `type`; Openi `type` | Enums differ (`CREDIT`/`DEBIT`, `CREDITO`/`DEBITO`, `INFLOW`/`OUTFLOW`). |
| Amount | `amount`/`transactionAmount.amount` (string) | Parse decimal, not float; Pluggy amounts may be numbers. |
| Occurred at | `date`/`transactionDateTime`/`transacted_at`/`transactionAt` | Belvo notes Bradesco/Itaú/Sicoob may return `00:00:00.000Z`. |
| Settled state | Pluggy/Openi `status=POSTED`; Celcoin/Lina/Klavi `completedAuthorisedPaymentType=TRANSACAO_EFETIVADA`; Belvo `status=PROCESSED` | Do not map by name alone: Belvo uses `PENDING`/`PROCESSED`, Pluggy `PENDING`/`POSTED`. Only settled rows have a stable institution id. |
| Counterparty name | Pluggy `paymentData.*.name`; Openi `payer/receiver.name`; Tecnospeed `participantPayer/Receiver.name` | Others: parse `transactionName`/`description`; may be empty. |
| Counterparty document | `partieCnpjCpf`, `counterparty.document_number`, `payer/receiver.document`, `participantPayer/Receiver.documentNumber.value` | Klavi V1.1 has none; batch/credit exceptions may lack it. |
| Counterparty ISPB | Pluggy `routingNumberISPB`; Celcoin `codeISPB`; Openi `routingNumberIspb`; Tecnospeed `routingNumberISPB` | Belvo/Klavi/Lina only COMPE; map. |
| Stable transaction id | Pluggy `providerId`; Belvo `internal_identification`; Celcoin `transactionId` (settled only); Lina `transactionId`; Tecnospeed `transactionId` | Openi `institutionTransactionId` is explicitly not guaranteed; PENDING/future rows may change. |
| New-transaction signal | Pluggy `transactions/created`; Belvo `new_transactions_available`; Openi `TRANSACTIONS_CREATED`; Lina `account.transactions.updated` | Count/id only; fetch afterwards. Klavi/Celcoin/Tecnospeed: poll. |

**Recommendation for a DREX deployment.**

- **If the priority is maximum coverage plus the richest counterparty block through a transaction-level API:** Pluggy (paid) covers 30/30 major banks and returns name + document + ISPB, but it has no E2E and its `paymentData` fill is per-connector. Meu Pluggy is the only free personal path, but it is limited to 5 connections and personal use. Tecnospeed matches the coverage and fields but is statement/protocol-based and sales-led.
- **If the priority is self-service paid with a public price and structured name/document/ISPB:** Openi4Devs, from R$ 279,90/month. It is not itself BCB-authorised, its 800+ claim is unverified, and `institutionTransactionId` stability is not guaranteed.
- **If the priority is OF-native fields and a B2B contract:** Celcoin, because `codeISPB` + `partieCnpjCpf` come straight from the Accounts API. No name, no transaction webhook.
- **Do not choose Klavi V1.1 for document coverage.** Use V1 only with a Plain CPF contract; even then there is no name/ISPB/E2E.
- **Belvo** is viable only if its 21/30 coverage and no-name counterparty block are acceptable; it excludes personal use and costs R$ 1.500/month.
- **Iniciador** cannot be assessed until docs/sandbox access is obtained.
- **Tecnospeed** is a broad 136-bank statement aggregator with name/document/ISPB, but its 47-vs-136 discrepancy, statement-polling model and separate contract make it a secondary option.

### 5.1 Gap closure against `docs/research/aggregators.md` §7

The repository research listed open gaps. This wave closes or narrows these:

| Gap from the repository research | Status after this wave | Evidence |
|---|---|---|
| Pluggy institution list | **closed** | 142-row OF list + 22 direct connectors; per-connector payment-data table. |
| Belvo institution list | **closed** | 48 data rows / 29 brands, with BETA flags and 12-month history. |
| Klavi institution list | **closed** | 70 participants; Open Data is a separate `institutionType` with no public list. |
| Klavi V1.1 counterparty document | **closed** | V1.1 changelog explicitly deletes `partieCnpjCpf`; V1 is "Plain CPF". |
| Celcoin institution list | **narrowed** | No static list; the documented mechanism is the live BCB directory (`GET /baas/v1/open/itp/participants/brands`), 137 accounts-capable brands on 2026-12-07. |
| Openi4Devs institution list | **narrowed** | No static list; `GET /v1/connectors` (401 unauth); 800+ claim not reproducible against 213 active brands. |
| Openi4Devs direct connectors | **narrowed** | Enterprise includes "conectores diretos ... conforme cobertura contratada"; no list. |
| Lina institution list | **narrowed** | Public "50+"; docs endpoint returns the dynamic Open Finance participant list. |
| Meu Pluggy `paymentData` | **partially closed** | Connector-level Payment Data flag is green; Pix-specific fill table is still unpublished. |
| Pluggy `referenceNumber` = E2E? | **still open** | Docs only say "identifier ... provided by the institution"; no format guarantee. |
| Belvo counterparty coverage | **still open** | No per-institution table; schema allows nullable counterparty. |
| Belvo legal receptor role | **still open** | OFDA consent model confirmed; legal role/authorisation not restated on the pages fetched. |
| Celcoin/Klavi/Lina prices | **still open** | No public price page found; all sales-led. |
| Openi payer/receiver fill rates | **still open** | No coverage table; "quando a instituição informa". |
| Openi personal/non-commercial eligibility | **still open** | Plans say "Uso comercial"; terms define EMPRESA broadly. |
| Iniciador fields/webhook/sandbox/price | **still open** | Docs behind Clerk login; public page only claims 100+/12 months. |
| Which participant stands behind Openi | **still open** | Openi says it is a technology company, not BCB-authorised; the contracting participant is not named. |
| Whether any bank's `transactionId` is the E2E | **still open** | No vendor documents it; only production data can settle it. |
| Official `codeISPB` coverage per bank | **still open** | Celcoin/Pluggy/Openi/Tecnospeed expose ISPB, but no per-bank coverage table except Pluggy's CPF/CNPJ table. |
| Quanto 2026 status | **still open** | No 2026 official statement; site is a placeholder. |

New findings not in the repository research: Pluggy's direct PF connectors are being discontinued (Bradesco PF/Itaú PF delisted, XP following); Pluggy added an OF Celcoin Baas connector (July/2026); Tecnospeed's support article lists 136 banks while its product page says 47+; Openi's 800+ claim conflicts with the 213 active brands in the official directory.

## 6. Unverified

1. **Iniciador field-level API** — `docs.iniciador.com.br` redirects to a Clerk sign-in; Cloudflare blocks curl. Endpoint paths, `transactionId`/E2E semantics, `partieCnpjCpf`, `codeISPB`, webhook catalogue, sandbox and price are all unconfirmed. URL: https://docs.iniciador.com.br/
2. **Iniciador new-transaction webhook** — public pages mention webhooks for Transferências Inteligentes/Pagamentos Agênticos, not for Dados Bancários; no public source confirms a data-transaction webhook.
3. **Openi4Devs connector list/count** — `GET /v1/connectors` requires a key (401 unauth); the 800+ claim conflicts with the official directory (213 active brands, 137 with accounts API on 2026-12-07). URL: https://developer.openi.com.br/docs/openfinance/connectors/list-connectors
4. **Openi4Devs per-institution fill rates** — no coverage table; `payer`/`receiver` values are "quando a instituição informa". Personal/non-commercial self-hosting eligibility is also unconfirmed; pricing says "Uso comercial". URL: https://openi4devs.com.br/precos
5. **Celcoin exact institution list, per-institution fill, price and individual/small-company contract eligibility** — dynamic directory; sandbox credentials require CNPJ and sales/support contact; production requires homologation and contract. URL: https://developers.celcoin.com.br/docs/obtendo-acesso-%C3%A0s-apis
6. **Lina exact list, price and trial self-service** — public page claims 50+; docs endpoint is dynamic; no price; 30-day trial advertised but signup flow not verified. URL: https://linaopenx.com.br/trial
7. **Klavi Open Data-only list and price** — `institutionType=2` exists, but no separate list; API Only is sales-led; no public price. URL: https://docs.klavi.ai/connect/get-institution-list
8. **Pluggy `referenceNumber`/`providerId` vs E2E** — docs only say "identifier provided by the institution"/"provider's identifier"; no format guarantee. Whether Meu Pluggy's free connector fills `paymentData` for Pix is also untested (connector-level Payment Data flag is green). URL: https://docs.pluggy.ai/en/docs/products/transactions
9. **Belvo per-institution counterparty coverage and name** — `TransactionCounterparty` has no name field; whether any institution puts a name in `description` or an undocumented field is untested. BETA quality varies. URL: https://developers.belvo.com/_bundle/@l10n/pt-BR/apis/BelvoOpenApiSpec.json?download
10. **Tecnospeed coverage discrepancy** — support article says 136 institutions; product page says 47+ enabled (44 PF, 36 PJ). Per-bank `participantPayer/Receiver` fill, price and whether `referenceNumber` ever carries an E2E are unpublished/untested. URLs: https://atendimento.tecnospeed.com.br/hc/pt-br/articles/35369165374871-Bancos-Dispon%C3%ADveis-para-Extratos-Open-Finance and https://tecnospeed.com.br/plugbank/api-open-finance/
11. **No aggregator returns `txid`, Pix key or a reliable refund marker** — no such field was found in the reviewed schemas, but this was not tested end-to-end against production data.
12. **Official directory counts are a moving snapshot** — 105 active organisations / 213 active brands / 137 brands with an active accounts API on 2026-12-07; not contractual coverage for any aggregator. URL: https://data.directory.openbankingbrasil.org.br/participants
13. **Finnet** — identified as another B2B multibank/Open Finance aggregator (120+ institutions), but its API docs are login-gated and it was not assessed. URL: https://openbanking-docs.finnet.com.br/homol/docs
14. **Quanto's 2026 legal status** — 2024 reporting says dormant/seeking sale; no 2026 official statement; site is a placeholder. URL: https://www.quanto.com.br/
15. **Belvo's ITP authorisation** — the OFDA consent flow is confirmed as regulated Open Finance, but the 2022 Belvo blog announcing its BCB ITP authorisation returned a Cloudflare block when re-fetched on 2026-12-07; the exact legal role (ITP vs receptor) should be re-checked. URL: https://belvo.com/pt-br/blog/belvo-recebe-autorizacao-para-atuar-com-pagamentos/
16. **International aggregators (Plaid, Salt Edge, Tink, TrueLayer)** — no Brazil-specific official coverage/Pix documentation was found in this wave; their presence in third-party trackers is not evidence of Brazil coverage.

## 7. Sources (primary, fetched 2026-12-07 unless dated otherwise)

- Open Finance Brasil participant directory — https://data.directory.openbankingbrasil.org.br/participants (snapshot 2026-12-07)
- Pluggy — [OF institutions](https://docs.pluggy.ai/en/docs/open-finance/institutions-coverage), [payment data](https://docs.pluggy.ai/en/docs/open-finance/payment-data), [transactions](https://docs.pluggy.ai/en/docs/products/transactions), [connectors](https://docs.pluggy.ai/en/docs/connections/connectors-coverage), [changelog](https://docs.pluggy.ai/en/changelog), [pricing](https://www.pluggy.ai/precos), [Meu Pluggy](https://www.pluggy.ai/meu-pluggy)
- Belvo — [OFDA institutions](https://developers.belvo.com/products/aggregation_brazil/aggregation-brazil-institutions), [transaction schema](https://developers.belvo.com/_bundle/@l10n/pt-BR/apis/BelvoOpenApiSpec.json?download), [transaction reference](https://developers.belvo.com/pt-br/apis/belvoopenapispec/transactions/transactionopenfinancebrazil), [webhooks](https://developers.belvo.com/developer_resources/resources-webhooks-aggregation), [pricing](https://belvo.com/pt-br/planos-precos/)
- Klavi — [participants](https://docs.klavi.ai/connect/participant-institutions), [institution list](https://docs.klavi.ai/connect/get-institution-list), [checking account versions](https://docs.klavi.ai/connect/checkingaccount), [V1.1](https://docs.klavi.ai/connect/YnXR-v11), [API Only](https://docs.klavi.ai/connect/api-only), [webhooks](https://docs.klavi.ai/connect/product-webhooks), [release history](https://docs.klavi.ai/connect/release-history)
- Celcoin — [brands](https://developers.celcoin.com.br/docs/marcas-no-open-finance), [list brands](https://developers.celcoin.com.br/docs/listar-marcas-no-open-finance), [brands API](https://developers.celcoin.com.br/reference/get_open-keys-itp-api-v2-participants-brands), [accounts](https://developers.celcoin.com.br/docs/accounts), [credentials](https://developers.celcoin.com.br/docs/obtendo-acesso-%C3%A0s-apis), [llms index](https://developers.celcoin.com.br/llms.txt)
- Openi4Devs — [connectors](https://developer.openi.com.br/docs/openfinance/connectors/list-connectors), [overview](https://developer.openi.com.br/docs/openfinance/connectors/overview), [transactions](https://developer.openi.com.br/docs/openfinance/bank-account/list-transactions), [webhooks](https://developer.openi.com.br/docs/openfinance/webhooks/receiving-webhooks), [auth](https://developer.openi.com.br/docs/openfinance/autenticacao), [product](https://openi4devs.com.br/api-open-finance), [pricing](https://openi4devs.com.br/precos)
- Lina — [institutions](https://lina-itp.readme.io/reference/listinstitutions), [transactions](https://lina-itp.readme.io/reference/getaccounttransactions), [events](https://lina-itp.readme.io/reference/catalogo-de-eventos), [Data Link](https://linaopenx.com.br/data-link), [trial](https://linaopenx.com.br/trial)
- Iniciador — [Dados Bancários](https://iniciador.com.br/produtos/dados-bancarios), [legal](https://iniciador.com.br/legal), [docs login](https://docs.iniciador.com.br/)
- Tecnospeed — [banks](https://atendimento.tecnospeed.com.br/hc/pt-br/articles/35369165374871-Bancos-Dispon%C3%ADveis-para-Extratos-Open-Finance), [first steps](https://atendimento.tecnospeed.com.br/hc/pt-br/articles/35067267960343-Comece-por-aqui-Primeiros-passos-com-a-API-de-Extrato-via-Open-Finance-da-Tecnospeed), [movements](https://atendimento.tecnospeed.com.br/hc/pt-br/articles/35069318947223-Busca-de-Movimentos-Financeiros-de-Extrato-Open-Finance-Protocolo-Detalhado), [product](https://tecnospeed.com.br/plugbank/api-open-finance/), [OpenAPI](https://docs.pagamentobancario.com.br/api.json)

## Appendix A — Pluggy Open Finance list (142 rows)

Source: [Open Finance Institutions Coverage](https://docs.pluggy.ai/en/docs/open-finance/institutions-coverage), consulted 2026-12-07. Each row is an institution/context; the same brand may appear more than once in Pluggy's connector ids (Personal/Business/Investments), but the table below is the page's row set.

| # | Institution | # | Institution | # | Institution |
|---|---|---|---|---|---|
| 1 | 6P Bank | 2 | 99Pay | 3 | Ágora Investimentos |
| 4 | Apex | 5 | ASA | 6 | Atlanta |
| 7 | Axiis Bank | 8 | Banco Bmg | 9 | Banco BRB |
| 10 | Banco Digio | 11 | Banco do Brasil | 12 | Banco do Nordeste do Brasil |
| 13 | Banco Guanabara | 14 | Banco Master | 15 | Banco Mercantil |
| 16 | Banco PAN | 17 | Banco Sofisa | 18 | Banrisul |
| 19 | BPO Bank | 20 | Bradescard | 21 | Bradesco |
| 22 | BTGPactual | 23 | BTGPactual Investimentos | 24 | BV - Corporate |
| 25 | BV - Pessoa Física - APP | 26 | BV - Pessoa Física - Web | 27 | C6 Bank |
| 28 | CAIXA - clientes sem conta | 29 | Caixa Econômica Federal | 30 | Caixa Tem |
| 31 | Cartão Atacadão | 32 | Cartão Carrefour | 33 | Cartão Sam's Club |
| 34 | CEAPE BANK | 35 | Celcoin Baas | 36 | Cielo |
| 37 | Citi | 38 | Clear Corretora | 39 | Concept |
| 40 | Conta Bemol | 41 | Conta Universal | 42 | CRB Money |
| 43 | Dezbrazil | 44 | DMX | 45 | Ease Bankly |
| 46 | Ella Bank | 47 | EMCASH | 48 | EQI |
| 49 | ESBank | 50 | Exclusive | 51 | Fixxbank |
| 52 | Genius | 53 | Giffty | 54 | Gift Premium |
| 55 | Glorya | 56 | GoalBox | 57 | Gold Pass |
| 58 | GS3 | 59 | H+ plus | 60 | HausBank |
| 61 | Health Cash | 62 | Hiperbanco | 63 | Hyak Bank |
| 64 | Ibanx | 65 | iHold | 66 | IlevaCard |
| 67 | Imobi Bank | 68 | Incentivale | 69 | InfinitePay |
| 70 | Inova | 71 | Inter | 72 | Investimentos BB |
| 73 | Íon | 74 | Itaú | 75 | Itaú BBA |
| 76 | Itaú Emps | 77 | JoyCard | 78 | Lemon |
| 79 | Lothus | 80 | Mais Todos | 81 | Mark Up |
| 82 | Meirelles | 83 | Méliuz | 84 | Mercado Pago |
| 85 | Meu Premio | 86 | Meu Premio 360 | 87 | Midway |
| 88 | Monte Bravo | 89 | Moovi | 90 | MOTTU |
| 91 | Multipremium | 92 | Necton | 93 | Neon |
| 94 | Next | 95 | Nitybank | 96 | Nubank |
| 97 | Omnion | 98 | Onn Marketing | 99 | Ovni |
| 100 | P2x | 101 | PagBank | 102 | Pague Veloz Serasa |
| 103 | PayCard | 104 | PicPay | 105 | PicPay Negócios |
| 106 | Player's Bank | 107 | Pocket | 108 | Porto Bank |
| 109 | POWPAY | 110 | Prix | 111 | Pulse |
| 112 | QI SCD | 113 | Rapidium Bank | 114 | RecargaPay |
| 115 | Rede Celcoin | 116 | RelacionaMais | 117 | Resolve Bank |
| 118 | Rhiza Bank | 119 | Rico Investimentos | 120 | Safra |
| 121 | Safra Financeira | 122 | Santander | 123 | Santander Cartões |
| 124 | Santander Corretora | 125 | SEMEC BANK | 126 | Sicoob |
| 127 | Sicredi | 128 | Simpbank | 129 | Smart |
| 130 | Snob Bank | 131 | Spin | 132 | Stone Pagamentos |
| 133 | Suppero | 134 | Tokpay | 135 | Toro Investimentos |
| 136 | Uber Conta by Digio | 137 | Unicred | 138 | Unique |
| 139 | Uze | 140 | Won Bank | 141 | Woop |
| 142 | XP Banking |  |  |  |  |

## Appendix B — Pluggy direct connectors (22)

Source: [Connectors coverage](https://docs.pluggy.ai/en/docs/connections/connectors-coverage), consulted 2026-12-07. Includes non-bank entries (`Ethereum networks`, `MeuPluggy`) and investment/previdência connectors.

- Banco do Brasil Previdência
- Ethereum networks
- Inter
- Mercado Pago
- MeuPluggy
- Wise
- Banco do Brasil Empresas
- Banco do Nordeste do Brasil Empresas
- Banrisul Empresas
- Bradesco Empresas
- Cora
- Efí Bank
- Inter Empresas
- Itaú Empresas
- Santander Empresas
- Avenue
- BTGPactual (214)
- Caixa Previdência
- EQI
- Mercado Bitcoin
- Necton
- XP Investimentos

## Appendix C — Belvo OFDA brands (29 unique brand names from 48 rows)

Source: [Available Institutions (OFDA)](https://developers.belvo.com/products/aggregation_brazil/aggregation-brazil-institutions), consulted 2026-12-07. Belvo lists retail/business variants separately; names are de-duplicated here (`Itaú` normalised from the page's `Itáu` typo).

| # | Institution | # | Institution | # | Institution |
|---|---|---|---|---|---|
| 1 | BS2 | 2 | BTG | 3 | BTG Empresas |
| 4 | Banco BMG | 5 | Banco BV | 6 | Banco Pan |
| 7 | Banco do Brasil | 8 | Banco do Nordeste | 9 | Banrisul |
| 10 | Bradesco | 11 | Bradesco Card | 12 | Caixa |
| 13 | Citi | 14 | Digio | 15 | Digio (Uber) |
| 16 | Itaucard | 17 | Itaú | 18 | Mercado Pago |
| 19 | Next | 20 | Nubank | 21 | PicPay |
| 22 | Safra | 23 | Safrapay | 24 | Santander |
| 25 | Santander Card | 26 | Sicoob | 27 | Sicredi |
| 28 | Unicred | 29 | XP |  |  |

## Appendix D — Klavi participants (70)

Source: [Participant Institutions](https://docs.klavi.ai/connect/participant-institutions), HTTP Last-Modified 2026-12-07; release history 2025-11-24. This is the Open Finance Link list; Open Data-only participants are not separately published.

| # | Institution | # | Institution | # | Institution |
|---|---|---|---|---|---|
| 1 | Banco do Brasil | 2 | Banco Santander Pessoa Física | 3 | CAIXA |
| 4 | Itaú | 5 | Bradesco Pessoa Física | 6 | Nubank |
| 7 | Mercado Pago | 8 | PicPay | 9 | Banco Santander Pessoa Jurídica |
| 10 | Bradesco Pessoa Jurídica | 11 | PicPay Negócios | 12 | Ágora Investimentos |
| 13 | Banco Bmg S.A | 14 | banco Digio | 15 | Banco do Nordeste do Brasil S.A. |
| 16 | Banco PAN | 17 | Banco Paulista | 18 | Banco XP S.A. |
| 19 | Banrisul | 20 | BTG Banking | 21 | BTG Empresas |
| 22 | BTG Investimentos | 23 | Investimentos BB | 24 | Íon |
| 25 | next | 26 | Safra Empresas | 27 | Safra Financeira |
| 28 | Safra PF | 29 | SafraPay | 30 | Sicoob |
| 31 | Sicredi | 32 | Uber Conta by Digio | 33 | Unicred |
| 34 | Woop | 35 | Banco BV Private | 36 | Méliuz |
| 37 | Banco XP S.A. - Rico | 38 | Banco BV Corporate | 39 | XP Empresas |
| 40 | BV Pessoa Física | 41 | Bradescard | 42 | CAIXA Tem |
| 43 | Getnet | 44 | CIELO | 45 | InfinitePay |
| 46 | STONE PAGAMENTOS S.A. | 47 | Neon | 48 | Banco Inter Dados PF |
| 49 | Banco Inter PJ | 50 | PagBank | 51 | C6 Bank |
| 52 | 99Pay | 53 | Banco Mercantil | 54 | Midway |
| 55 | BRB - Banco de Brasilia SA | 56 | CAIXA - clientes sem conta | 57 | Crefisa |
| 58 | DOCK | 59 | Cartão Carrefour | 60 | Banco Sofisa S.A. |
| 61 | Shopee | 62 | Contabilizei | 63 | Cartão Atacadão |
| 64 | Cartão Sam´s Club | 65 | Santander Cartões Pessoa Física | 66 | Credicard |
| 67 | Santander Cartões Pessoa Jurídica | 68 | Porto Bank | 69 | Itaú Empresas |
| 70 | RecargaPay |  |  |  |  |

## Appendix E — Tecnospeed banks (136)

Source: [Bancos Disponíveis para Extratos Open Finance](https://atendimento.tecnospeed.com.br/hc/pt-br/articles/35369165374871-Bancos-Dispon%C3%ADveis-para-Extratos-Open-Finance), updated 2026-10-15. The product page's "47+ enabled" claim conflicts; see §6.

| # | Institution | # | Institution | # | Institution |
|---|---|---|---|---|---|
| 1 | 6P Bank | 2 | 99Pay | 3 | Ágora Investimentos |
| 4 | Apex | 5 | ASA | 6 | Atlanta |
| 7 | Axiis Bank | 8 | Banco Bmg | 9 | Banco BRB |
| 10 | Banco Digio | 11 | Banco do Brasil | 12 | Banco do Nordeste do Brasil |
| 13 | Banco Guanabara | 14 | Banco Master | 15 | Banco Mercantil |
| 16 | Banco PAN | 17 | Banco Sofisa | 18 | Banrisul |
| 19 | BPO Bank | 20 | Bradescard | 21 | Bradesco |
| 22 | BTGPactual | 23 | BTGPactual Investimentos | 24 | BV - Corporate |
| 25 | BV - Pessoa Física - APP | 26 | BV - Pessoa Física - Web | 27 | BV - Private |
| 28 | C6 Bank | 29 | Caixa Econômica Federal | 30 | Caixa Tem |
| 31 | Cartão Atacadão | 32 | Cartão Carrefour | 33 | Cartão Sam's Club |
| 34 | CEAPE BANK | 35 | Celcoin Baas | 36 | Cielo |
| 37 | Citi | 38 | Concept | 39 | Conta Bemol |
| 40 | Conta Universal | 41 | CRB Money | 42 | Crefisa |
| 43 | Dezbrazil | 44 | DMX | 45 | Ease Bankly |
| 46 | Ella Bank | 47 | EMCASH | 48 | ESBank |
| 49 | Exclusive | 50 | Fixxbank | 51 | Genius |
| 52 | Giffty | 53 | Gift Premium | 54 | Glorya |
| 55 | GoalBox | 56 | Gold Pass | 57 | GS3 |
| 58 | H+ plus | 59 | HausBank | 60 | Health Cash |
| 61 | Hiperbanco | 62 | Hyak Bank | 63 | Ibanx |
| 64 | iHold | 65 | IlevaCard | 66 | Imobi Bank |
| 67 | Incentivale | 68 | InfinitePay | 69 | Inova |
| 70 | Inter | 71 | Itaú | 72 | Itaú BBA |
| 73 | Itaú Emps | 74 | JoyCard | 75 | Lemon |
| 76 | Lothus | 77 | Mais Todos | 78 | Mark Up |
| 79 | Meirelles | 80 | Méliuz | 81 | Mercado Pago |
| 82 | Meu Premio | 83 | Meu Premio 360 | 84 | Midway |
| 85 | Moovi | 86 | MOTTU | 87 | Multipremium |
| 88 | Necton | 89 | Neon | 90 | Next |
| 91 | Nitybank | 92 | Nubank | 93 | Omnion |
| 94 | Onn Marketing | 95 | Ovni | 96 | P2x |
| 97 | PagBank | 98 | Pague Veloz Serasa | 99 | PayCard |
| 100 | PicPay | 101 | Player's Bank | 102 | Pocket |
| 103 | Porto Bank | 104 | POWPAY | 105 | Prix |
| 106 | Pulse | 107 | QI SCD | 108 | Rapidium Bank |
| 109 | RecargaPay | 110 | Rede Celcoin | 111 | RelacionaMais |
| 112 | Resolve Bank | 113 | Rhiza Bank | 114 | Safra |
| 115 | Safra Financeira | 116 | SafraPay | 117 | Santander |
| 118 | Santander Cartões | 119 | SEMEC BANK | 120 | Sicoob |
| 121 | Sicredi | 122 | Simpbank | 123 | Smart |
| 124 | Snob Bank | 125 | Spin | 126 | Stone Pagamentos |
| 127 | Suppero | 128 | Tokpay | 129 | Toro Investimentos |
| 130 | Uber Conta by Digio | 131 | Unicred | 132 | Unique |
| 133 | Uze | 134 | Won Bank | 135 | Woop |
| 136 | XP Banking |  |  |  |  |

## Appendix F — Official Open Finance directory brands with an active `accounts` API (137)

Source: [Open Finance Brasil participant directory](https://data.directory.openbankingbrasil.org.br/participants), JSON snapshot fetched 2026-12-07. An *organisation* is the legal entity (105 active organisations); a *brand* is `CustomerFriendlyName` on an active `AuthorisationServer` (213 active brands). This appendix keeps only brands whose active `ApiResources` include `accounts` (137), because that is the minimum to read Pix transactions. A brand here is *reachable in the directory*, not proof that any aggregator has onboarded it or that it returns counterparty data.

| # | Brand | # | Brand | # | Brand |
|---|---|---|---|---|---|
| 1 | 99Pay | 2 | Agibank | 3 | ASA Sociedade Credito Fina Invest. S.A. |
| 4 | Atlanta | 5 | Azimut Brasil | 6 | Banco Bmg S.A |
| 7 | Banco BRB | 8 | banco BV | 9 | banco BV - Corporate |
| 10 | BANCO DE LA NACION ARGENTINA | 11 | banco Digio | 12 | Banco do Brasil |
| 13 | Banco do Nordeste do Brasil S.A. | 14 | Banco Guanabara | 15 | Banco Inter PF |
| 16 | Banco Inter PJ | 17 | Banco Mercantil | 18 | Banco PAN |
| 19 | Banco Safra | 20 | Banco Santander Pessoa Física | 21 | Banco Santander Pessoa Jurídica |
| 22 | Banco Sofisa S.A. | 23 | Banco XP S.A. | 24 | Banco XP S.A. (Rico) |
| 25 | Banco XP S.A. (XP Empresas) | 26 | Banrisul | 27 | BBC Digital |
| 28 | Bradesco Empresas e Negócios | 29 | Bradesco Pessoa Física | 30 | Bradesco Pessoa Jurídica |
| 31 | BTG Banking | 32 | BTG Empresas | 33 | BTG Investimentos |
| 34 | C6 Bank | 35 | CAIXA | 36 | CAIXA Tem |
| 37 | Cartão Carrefour | 38 | Casas Bahia Pay | 39 | CEAPE BANK |
| 40 | Celcoin Baas | 41 | CIELO | 42 | CITI |
| 43 | Citibank Distribuidora De TVM | 44 | Citibank N.A. | 45 | Clear Corretora |
| 46 | Concept | 47 | Conta Bemol | 48 | Conta Universal |
| 49 | Contabilizei | 50 | CRB Money | 51 | Crefisa |
| 52 | Dezbrazil | 53 | DMX | 54 | Ease Bankly |
| 55 | EMCASH | 56 | EQI | 57 | ESBank |
| 58 | Exclusive | 59 | Fixxbank | 60 | Genius |
| 61 | Get Conta by Getnet | 62 | Getnet | 63 | Giffty |
| 64 | Gift Premium | 65 | Glorya | 66 | GoalBox |
| 67 | Gold Pass | 68 | GS3 | 69 | H+ plus |
| 70 | HausBank | 71 | Hyak Bank | 72 | Ibanx |
| 73 | iHold | 74 | IlevaCard | 75 | Impact Bank |
| 76 | Incentivale | 77 | InfinitePay | 78 | Inova |
| 79 | Investimentos BB | 80 | Itaú | 81 | Itaú Empresas |
| 82 | Itaú Emps | 83 | Iti | 84 | JoyCard |
| 85 | Kamino | 86 | Lemon | 87 | MaisTODOS |
| 88 | Maree (Shopee) | 89 | Mark Up | 90 | Mercado Pago |
| 91 | Meu Premio | 92 | Meu Premio 360 | 93 | Midway S.A. |
| 94 | modalmais Trader | 95 | Monte Bravo | 96 | Moovi |
| 97 | MOTTU | 98 | Multipremium | 99 | Méliuz |
| 100 | Nação BRB FLA | 101 | Necton | 102 | Neon |
| 103 | next | 104 | Nubank | 105 | Omnion |
| 106 | Onn Marketing | 107 | P2x | 108 | PagBank |
| 109 | PagueVeloz (Serasa) | 110 | PayCard | 111 | PicPay |
| 112 | PicPay Empresas | 113 | Pocket | 114 | Porto Bank |
| 115 | Porto Bank PJ | 116 | POWPAY | 117 | Prix |
| 118 | Pulse | 119 | QI SCD S.A. | 120 | RecargaPay |
| 121 | RelacionaMais | 122 | Safra Empresas | 123 | SEMEC BANK |
| 124 | Shopee Vendedor | 125 | Sicoob | 126 | Sicredi |
| 127 | Smart | 128 | Spin | 129 | Stone e Ton |
| 130 | Suppero | 131 | Tokpay | 132 | Uber Conta by Digio |
| 133 | Unicred | 134 | Unique | 135 | WHG |
| 136 | Woop | 137 | Íon |  |  |

