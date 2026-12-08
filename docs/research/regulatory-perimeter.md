# pixhist — regulatory perimeter

**Status:** research report for the pixhist repository (branch `main`).  
**Research date:** 2026-12-07. All consolidated texts were read on that date; later amendments may exist.  
**Question:** does operating pixhist — read-only aggregation and storage of a user's own Pix transaction records, with no custody and no payment initiation — require authorization from Banco Central do Brasil (BCB)? What else binds it (bank secrecy, cyber/outsourcing rules, Pix brand, Marco Civil, consumer law, screen scraping)?

**Method:** primary sources only where possible: Planalto (federal laws), BCB normative portal/API and consolidated PDFs, BCB official pages/FAQ, and the Pix brand manual published by BCB. Every factual claim below carries a source link. Items I could not confirm from a primary source are listed in section 11. This is a technical-legal research report, not a formal legal opinion; a Brazilian lawyer should confirm the conclusion before a commercial launch.

**Executive answer.** No BCB authorization is required for the activity as described: pixhist is not a payment institution under Lei 12.865/2013, art. 6º, III (it does not adhere to a payment arrangement and does not perform any listed payment service), not an arrangement `instituidor`, not a Pix participant, and not an Open Finance participant. It remains subject to the LGPD, to Marco Civil access-log duties if it is hosted as a service, to the CDC if it is offered to consumers, and to the contractual flow-down of Res. CMN 4.893/2021 or Res. BCB 85/2021 if it serves regulated institutions. It must not initiate payments, hold funds, manage payment accounts, credential merchants, operate an arrangement, join Pix/Open Finance as a participant, use the Pix brand/logo as a mark, or scrape bank credentials. The analysis and the exact boundary follow.

---

## 0. The activity being assessed

pixhist is a self-hostable API service that aggregates one person's or company's Pix history across bank accounts held by the same CPF/CNPJ into one SQLite file (`/home/vgpnk/Projects/pixhist/docs/CONTRACT.md`). The owner plugs accounts in through four connectors:

- canonical JSON push;
- the BCB Pix webhook (a PSP-side notification received by the owner's endpoint);
- Open Finance transactions (today necessarily through an authorized participant or a partner of one);
- Pix receipts (comprovantes) shared by the owner from a bank app.

pixhist does **not**: hold funds, open or manage a payment account, issue payment instruments, accept payments for merchants, initiate or authorize a payment transaction, or operate a payment arrangement. It ingests records after the fact, deduplicates on the Pix `endToEndId`, stores the raw payload, and exposes read-only history/summary/export endpoints. That is the factual premise of this report.

---

## 1. BCB authorization: Lei nº 12.865/2013 and the payment-institution modalities

### 1.1 The legal test

Lei nº 12.865/2013 defines a **payment arrangement** (`arranjo de pagamento`) as the set of rules and procedures governing a payment service offered to the public and accepted by more than one payee, with direct access by end users ([Lei 12.865/2013, art. 6º, I](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/lei/l12865.htm)). It defines an **instituição de pagamento** as a legal entity that, **adhering to one or more payment arrangements**, has as its main or ancillary activity, alternatively or cumulatively, one of the activities in art. 6º, III, “a” to “h” — providing cash-in/cash-out into payment accounts, executing or facilitating payment instructions, managing payment accounts, issuing payment instruments, credentialing acceptance of payment instruments, remitting funds, converting physical/scriptural money into electronic money, and other activities designated by BCB ([Lei 12.865/2013, art. 6º, III](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/lei/l12865.htm)). The same article defines payment account, payment instrument and electronic money ([Lei 12.865/2013, art. 6º, IV–VI](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/lei/l12865.htm)). BCB is empowered to authorize the constitution and functioning of payment institutions and to discipline the arrangements ([Lei 12.865/2013, art. 9º, IV and V](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/lei/l12865.htm)).

The current BCB resolution that classifies payment institutions is **Resolução BCB nº 80, de 25/3/2021** (DOU 29/3/2021), consolidated text current to version 8 (6/11/2025) ([BCB, Resolução BCB nº 80](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=80)). Its art. 3º lists four modalities ([Res. BCB 80/2021, art. 3º](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=80)):

| Modality | Statutory definition (Res. BCB 80/2021, art. 3º) | pixhist? |
|---|---|---|
| I — emissor de moeda eletrônica | Manages a prepaid payment account for end users, provides payment transactions based on electronic money previously deposited, converts funds to/from physical or scriptural money, may enable acceptance of electronic money settled in a payment account it manages | **No.** pixhist does not manage a payment account or hold electronic money. |
| II — emissor de instrumento de pagamento pós-pago | Manages a post-paid payment account for a payer end user and provides payment transactions based on that account | **No.** No payment account, no post-paid instrument. |
| III — credenciador | Without managing a payment account: (a) enables payees to accept a payment instrument issued by a payment institution or financial institution participating in the same arrangement; and (b) participates in the settlement process as a creditor against the issuer under the arrangement rules | **No.** pixhist does not enable merchants to accept Pix and does not act as a creditor in settlement. |
| IV — iniciador de transação de pagamento (ITP) | Provides payment initiation: without managing a payment account and without ever holding the funds transferred | **No.** pixhist does not command any payment transaction; it reads records after settlement. |

The ITP definition is completed by art. 3º, § 2º: payment initiation is the service that **initiates a payment transaction ordered by the end user**, relative to a deposit or payment account, **commanded by an institution that does not hold the account to the institution that holds it** ([Res. BCB 80/2021, art. 3º, § 2º](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=80)). A read-only history has no “command” and no account-holding institution on the other side; the payment already happened. The ITP is also expressly prohibited from storing the set of credential data sufficient to authenticate the transaction, from requiring extra data, from using the data for another purpose, from changing the amount or any element of the authorized transaction, and from initiating transactions involving accounts at institutions outside the Brazilian Payments System ([Res. BCB 80/2021, art. 4º](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=80)). Those prohibitions are aimed at initiation, not at post-fact recording.

### 1.2 Authorization trigger and current transition

Historically, art. 9º required authorization for the `emissor de moeda eletrônica` and `iniciador` modalities. **Resolução BCB nº 494, de 5/9/2025** rewrote art. 9º so that a payment institution must request BCB authorization to **start providing a payment service**, and revoked the modality-specific incisos; it added art. 9º-A, with a transition window from 1/5/2026 to 31/5/2026 for previously unlicensed electronic-money issuers and for post-paid issuers/credentialers that began before 5/9/2025 ([Res. BCB 80/2021, arts. 9º and 9º-A, as amended by Res. BCB 494/2025](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=80)). As of 2026-12-07, the transition is over: any entity that is a payment institution and provides a payment service must be authorized. The point for pixhist is the antecedent: **it must first be a payment institution** (adhere to an arrangement and perform one of art. 6º, III activities). It is not.

### 1.3 Why pixhist fits none of the four modalities

- It does not adhere to any payment arrangement. Adhesion is part of the statutory definition ([Lei 12.865/2013, art. 6º, III](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/lei/l12865.htm)); pixhist is a user-side data tool, not a participant.
- It does not provide a payment service to the public. Storing, deduplicating, summarizing and exporting transaction records is not in the list of art. 6º, III, and is not “executing or facilitating a payment instruction”: no instruction is transmitted, no payment is authorized, no funds move. The records are a consequence of a payment already made.
- It does not manage a payment account, issue an instrument, credential acceptance, remit funds, or convert money. The four modalities in Res. BCB 80/2021, art. 3º, each require one of those.
- It does not “facilitate” payment instruction in the statutory sense merely by displaying a transaction. A display is not a command to the account-holding institution. This is the line discussed in § 1.4.

### 1.4 The ITP line: what would turn a read-only tool into initiation

The safest reading of the BCB rules is functional: if pixhist merely **shows** a Pix that already occurred, it is not initiating. If it **sends an instruction** to a bank/PSP to pay, schedule, authorize Pix Automático, or move funds — even a “one-click pay” or a pre-filled instruction that the user confirms — it is providing payment initiation in the sense of Res. BCB 80/2021, art. 3º, IV and § 2º, and would need to be an authorized ITP, a Pix participant in the `iniciador` modality, and an Open Finance participant ([Res. BCB 80/2021, art. 3º, IV and § 2º](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=80); [Regulamento Pix, arts. 23º, IV, and 25](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=1); [Res. Conjunta 1/2020, art. 6º, II](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_P.pdf)). A deep link that only opens the bank's own app, with no instruction transmitted by pixhist, is the conservative boundary; BCB has not published a specific rule on that fact pattern (see § 11).

### 1.5 Payment arrangement: pixhist is not an `instituidor`

An arrangement requires a set of rules and procedures for a payment service offered to the public and accepted by more than one payee, with direct access by end users ([Lei 12.865/2013, art. 6º, I](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/lei/l12865.htm)). The `instituidor` is the legal entity responsible for the arrangement and, where applicable, for the brand associated with it ([Lei 12.865/2013, art. 6º, II](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/lei/l12865.htm)). Resolução BCB nº 150/2021 consolidates the rules on arrangements, approves the regulation for arrangements that integrate the SPB, and sets the criteria for arrangements outside the SPB ([Res. BCB 150/2021, arts. 1º–2º](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=150)). pixhist does not set rules for acceptance of payments by multiple payees, does not settle transactions, and does not use a brand to identify a payment scheme. It is not an arrangement or an `instituidor`.

### 1.6 Pix participation: a data tool cannot be a Pix participant

The Pix Regulation (Annex to Resolução BCB nº 1/2020, consolidated text including amendments through Res. BCB 587/2026) admits the following participation modalities: `provedor de conta transacional`, `ente governamental`, `liquidante especial`, `iniciador`, and `instituição usuária` ([Regulamento Pix, art. 23º](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=1)). The requirements are addressed to financial institutions, payment institutions and the National Treasury; participation depends on adherence to the rules and on BCB approval after the cadastral/homologation process ([Regulamento Pix, arts. 24º–25º](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=1)). A technology provider is expressly contemplated in the Pix governance (the Fórum Pix includes “provedores e potenciais provedores de serviços de tecnologia da informação”), which confirms that tech providers are a category distinct from participants ([Regulamento Pix, art. 6º, II](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=1)). The Pix API is a participant-side component: participants that offer API functionalities must do so through the API Pix ([Regulamento Pix, arts. 15-A and 15-B](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=1)). Receiving a webhook copy as the owner's endpoint does not make pixhist a participant; the regulated party is the PSP that offers the API.

### 1.7 Open Finance: participants vs. partners

Only institutions authorized to operate by BCB are participants of Open Finance. Resolução Conjunta nº 1/2020 applies to “instituições financeiras, instituições de pagamento e demais instituições autorizadas a funcionar pelo Banco Central do Brasil” ([Res. Conjunta 1/2020, art. 1º](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_P.pdf)). Participants are defined by art. 6º; a data receiver is a **participating institution** that requests sharing from a transmitter ([Res. Conjunta 1/2020, art. 2º, III–IV](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_P.pdf)). The BCB FAQ is explicit: “Somente instituições autorizadas pelo Banco Central podem participar do Open Finance” ([BCB, FAQ “O Open Finance é seguro”, updated 24/7/2025](https://www.bcb.gov.br/meubc/faqs/p/o-open-finance-e-seguro)).

A non-authorized entity can still be an **`entidade parceira`** of a participant. The consolidated text (version 10, including Resolução Conjunta nº 21, de 22/10/2026) defines a `contrato de parceria` as any contract by a participating institution providing for the sharing of Open Finance registration/transaction data or data derived from it that remains identifiable, with the roles of `instituição integradora` (the participant data receiver) and `entidade parceira` (the non-authorized recipient) ([Res. Conjunta 1/2020, art. 2º, XVI–XVII, and art. 36º](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_P.pdf)). The partnership is subject to due diligence, contract clauses, express consent **per partner**, purpose-limited retention and deletion at the end, and a prohibition on the partner acting in the institution's name or using names typical of SFN/SPB institutions ([Res. Conjunta 1/2020, arts. 36º–39º](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_P.pdf)). The `instituição integradora` (the participant) remains responsible for the sharing ([Res. Conjunta 1/2020, art. 39º](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_P.pdf)).

So the `open_finance` connector has two possible architectures:

1. **Participant architecture:** pixhist itself would have to be an authorized institution and an Open Finance participant. That puts it inside the regulated perimeter (see § 9).
2. **Partner architecture:** pixhist is a technology/data partner of an authorized participant (`instituição integradora`), which obtains the consent and remains responsible. pixhist is not a participant, but the contract and data flow are regulated by Res. Conjunta 1/2020, arts. 36º–39º. This is the compliant way for a non-authorized company to receive Open Finance data. If pixhist acts exclusively as an **operator** under LGPD art. 5º, VII, the partnership rules do not apply ([Res. Conjunta 1/2020, art. 36º, § 11](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_P.pdf)); the participant remains responsible and the LGPD still applies.

The Open Finance rules also prohibit the sharing of credentials: the institutions' controls must ensure that the other institutions involved in the sharing **do not have access to the credentials used by the client for identification and authentication** ([Res. Conjunta 1/2020, art. 40º, § 2º, III](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_P.pdf)). This is the regulatory expression of the “no credential sharing” model discussed in § 7.

### 1.8 Bottom line on BCB authorization

On the facts in § 0, pixhist is **not** an `instituição de pagamento` under Lei 12.865/2013, art. 6º, III, because it does not adhere to an arrangement and does not perform any of the listed payment activities; it is **not** an `instituidor`; it is **not** a Pix participant; and it is **not** an Open Finance participant. It therefore does **not** need BCB authorization merely to store, deduplicate, summarize and export the owner's own Pix records. The conclusion changes the moment it starts to initiate payments, hold funds, manage payment accounts, credential merchants, operate an arrangement, or join Pix/Open Finance as a participant.

---

## 2. Lei Complementar nº 105/2001 (bank secrecy)

### 2.1 Who is bound

LC 105/2001 imposes a duty of secrecy on **financial institutions** in their active and passive operations and services provided ([LC 105/2001, art. 1º, caput](https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp105.htm)). The list in art. 1º, § 1º includes banks, securities distributors, exchange and securities brokers, credit/financing/investment companies, real-estate credit companies, credit-card administrators, leasing companies, organized over-the-counter market administrators, credit cooperatives, savings and loan associations, stock/commodities/futures exchanges, clearing and settlement entities, and other companies that, due to the nature of their operations, are considered financial institutions by the National Monetary Council ([LC 105/2001, art. 1º, § 1º, I–XIII](https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp105.htm)). Factoring companies are subject to the same rules ([LC 105/2001, art. 1º, § 2º](https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp105.htm)). Payment institutions are **not expressly named** in that list; their confidentiality duties come from BCB regulation (e.g., the contracting institution is responsible for “sigilo” in Res. BCB 85/2021, art. 14) and from the LGPD, and BCB's own Open Finance FAQ states that Open Finance data exchange is protected by the “Lei do Sigilo Bancário” and the LGPD ([BCB, FAQ “O Open Finance é seguro”](https://www.bcb.gov.br/meubc/faqs/p/o-open-finance-e-seguro); [Res. BCB 85/2021, art. 14](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=85)). The precise statutory extension of LC 105 to payment institutions is flagged in § 11.

### 2.2 The consent exception

LC 105/2001 expressly provides that it is **not** a breach of the duty of secrecy to reveal confidential information **with the express consent of the interested parties** ([LC 105/2001, art. 1º, § 3º, V](https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp105.htm)). That is the legal basis for the account holder to authorize their bank to disclose their data to a third party, and for the regulated Open Finance consent model. The consent must be express; the law does not prescribe a form, but the regulated Open Finance rules add specific requirements (electronic, free, informed, prior, specific purpose, term, revocation) ([Res. Conjunta 1/2020, art. 2º, VIII, and art. 10º](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_P.pdf)).

### 2.3 What this means when the holder hands over their own data

- The secrecy duty is owed **by the financial institution to the holder and to third parties**; it is not a property right of the institution over the holder's data. The holder can consent to disclosure ([LC 105/2001, art. 1º, § 3º, V](https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp105.htm)).
- When the holder **exports** their own statement or shares a receipt, the holder is not breaching LC 105; the bank's duty is not engaged by the holder's own act. The recipient's processing is governed by the **LGPD**, not by LC 105 directly.
- When a **bank or PSP transmits** data to pixhist, the bank needs a lawful basis. In Open Finance, that basis is the regulated consent; outside Open Finance, it would be the contract/consent with the holder plus the bank's own legal/regulatory analysis. pixhist should not assume that a user's click alone authorizes the bank to disclose; the bank's contract and the applicable regime matter.
- A Pix statement contains **third-party data** (counterparty names, masked documents, bank/ISPB). The holder's consent does not, by itself, cover the counterparties' personal data. pixhist must have its own LGPD basis for processing that data, minimize it (the contract already allows masked counterparty documents), and avoid secondary uses. This is a real product risk for a hosted multi-tenant service.

### 2.4 pixhist's position

pixhist is **not** a financial institution under LC 105/2001, so it is not directly bound by the LC 105 duty. But:

- If it receives data from a regulated institution under a contract, the contract will impose confidentiality and the flow-down of Res. CMN 4.893/2021 or Res. BCB 85/2021 (see § 3).
- If it receives data directly from the holder, LC 105 does not apply to pixhist, but the LGPD does: purpose, minimization, security, incident notification, data-subject rights, and a lawful basis ([LGPD, arts. 6º, 7º, 18, 46–48](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)).
- If pixhist itself becomes an Open Finance participant, it will be inside the regulated secrecy/consent regime; as a partner, it is contractually bound to the participant's obligations.

---

## 3. Resolução CMN nº 4.893/2021 and Resolução BCB nº 85/2021: cybersecurity, cloud and outsourcing

### 3.1 Scope and division

Resolução CMN nº 4.893, de 26/2/2021 (DOU 1/3/2021), applies to institutions authorized to operate by BCB and sets the cybersecurity policy and the requirements for contracting data processing, data storage and cloud computing services ([Res. CMN 4.893/2021, art. 1º](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20CMN&numero=4893)). Its sole paragraph excludes consortium administrators, payment institutions, securities brokers/distributors and exchange brokers, which follow BCB's own regulation ([Res. CMN 4.893/2021, art. 1º, parágrafo único, as amended by Res. CMN 5.117/2024](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20CMN&numero=4893)). For payment institutions, brokers, distributors, exchange brokers and virtual-asset service providers, the parallel rule is **Resolução BCB nº 85, de 8/4/2021** ([Res. BCB 85/2021, art. 1º, as amended by Res. BCB 368/2024 and 552/2026](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=85)). The two resolutions have the same architecture and nearly identical articles; the analysis below cites 4.893 and notes the equivalent in 85 where useful.

The rules cover **“serviços relevantes de processamento, armazenamento de dados e de computação em nuvem”**. “Cloud” includes infrastructure, platform and **SaaS** (execution, via the internet, of applications deployed or developed by the provider), so a hosted pixhist instance can fall within the definition if the regulated client classifies it as relevant ([Res. CMN 4.893/2021, art. 13º](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20CMN&numero=4893)). Relevance is assessed by the contracting institution based on the criticality of the service and the sensitivity of the data, including the data classification required by art. 3º, V, “c” ([Res. CMN 4.893/2021, art. 12º, § 1º](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20CMN&numero=4893)).

### 3.2 What the regulated institution must do

Before contracting a relevant service, the institution must adopt governance proportional to the risk and verify the provider's capacity to ensure: compliance with law/regulation; the institution's access to data and information; confidentiality, integrity, availability and recovery; adherence to certifications; access to independent audit reports; management information and monitoring resources; segregation of client data by physical or logical controls; and quality of access controls ([Res. CMN 4.893/2021, art. 12º, II, “a”–“h”](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20CMN&numero=4893)). The institution remains responsible for the reliability, integrity, availability, security and secrecy of the contracted services and for compliance with the law ([Res. CMN 4.893/2021, art. 14º](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20CMN&numero=4893)). It must notify BCB of the contracting of relevant services within 10 days, with the provider's name, the services and the countries/regions where data may be stored/processed ([Res. CMN 4.893/2021, art. 15º](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20CMN&numero=4893)). For provision abroad, it must observe the existence of a supervisory cooperation agreement, ensure no prejudice to the institution or to BCB supervision, define countries/regions in advance, and provide business-continuity alternatives; if there is no agreement, prior BCB authorization is required at least 60 days before contracting ([Res. CMN 4.893/2021, art. 16º](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20CMN&numero=4893)).

### 3.3 The contract clauses that flow down to the vendor

The contract for relevant services must include: the countries/regions where services may be provided and data stored/processed; security measures for transmission and storage; segregation of data and access controls while the contract is in force; on termination, transfer of data to the new provider or to the contracting institution and deletion by the replaced provider after transfer and integrity confirmation; the institution's access to information, certifications, audit reports and management resources; the provider's duty to notify the institution of subcontracting of relevant services; **BCB's access to contracts, documentation, information, stored data, backups and access codes**; measures the institution must adopt following a BCB determination; and the provider's duty to keep the institution informed of limitations ([Res. CMN 4.893/2021, art. 17º, I–IX](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20CMN&numero=4893); the equivalent is [Res. BCB 85/2021, art. 17º](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=85)). The contract must also provide for the resolution regime: full access by the resolution officer and 30-day prior notice of interruption, with a possible 30-day extension ([Res. CMN 4.893/2021, art. 17º, parágrafo único](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20CMN&numero=4893)).

### 3.4 What the rules do **not** do

They do **not** require the vendor itself to be authorized by BCB merely because it provides cloud/data services. The regulated institution remains responsible, and the vendor's obligations are contractual ([Res. CMN 4.893/2021, art. 14º](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20CMN&numero=4893)). In practice, a pixhist instance serving a bank or payment institution will be asked to accept: BCB access/audit; data segregation and access controls; incident notification; subcontracting notice; exit/transfer/delete; foreign-location conditions; and the institution's right to monitor. Those are the flow-down obligations. If pixhist only serves the account owner directly, Res. CMN 4.893/BCB 85 do not apply to pixhist at all; they apply to the bank that pixhist might contract with.

---

## 4. Regulamento do Pix: use of the Pix brand and name by non-participants

### 4.1 The regulation: the brand belongs to BCB and is licensed only to participants

The Pix Regulation states that the **Pix brand is the exclusive property of Banco Central do Brasil**, which grants Pix participants a temporary, non-exclusive and non-transferable license to use the brand in its nominative and symbol forms, under art. 139 of Lei nº 9.279/1996 ([Regulamento Pix, art. 16º](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=1)). The license begins when the institution is accepted as a Pix participant and is revoked if it leaves or loses participant status ([Regulamento Pix, art. 16º, §§ 1º–2º](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=1)). **Any type of use** of the brand must comply with the Regulation and the Manual de Uso da Marca ([Regulamento Pix, art. 16º, § 3º](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=1)). Participants are prohibited from claiming rights over the brand, questioning BCB's title, registering a company name/trade name/logo/domain containing Pix, associating Pix with unrelated products, or using Pix beyond the Regulation/Manual ([Regulamento Pix, art. 17º, I–V](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=1)).

A non-participant has **no license under the Pix Regulation**. The Regulation does not grant a “descriptive fair use” license; it grants a license to participants. The Manual, which is part of the Regulation ([Regulamento Pix, art. 2º, II](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=1)), contains the naming rules. The strongest reading is that a non-participant may refer to Pix **descriptively** (to describe the payment method) but may not use the brand as a product mark, logo, domain or company name. The legal backstop is trademark law: the owner has exclusive use of the registered mark ([Lei 9.279/1996, art. 129](https://www.planalto.gov.br/ccivil_03/leis/l9279.htm)); reproducing or imitating a registered mark in a way that can cause confusion is a crime ([Lei 9.279/1996, art. 189, I](https://www.planalto.gov.br/ccivil_03/leis/l9279.htm)); using another's expression/sign to create confusion between products or establishments is unfair competition ([Lei 9.279/1996, art. 195, IV](https://www.planalto.gov.br/ccivil_03/leis/l9279.htm)). High-renown marks get special protection in all fields of activity ([Lei 9.279/1996, art. 125](https://www.planalto.gov.br/ccivil_03/leis/l9279.htm)); whether Pix has been formally recognized as high renown by INPI is flagged in § 11.

### 4.2 The Manual de Uso da Marca (version 1.6, 14/5/2025)

The current Manual was published by **Instrução Normativa BCB nº 632, de 5/6/2025**, which discloses version 1.6 of the Manual as part of the Pix Regulation ([BCB, IN 632/2025](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?numero=632&tipo=Instru%C3%A7%C3%A3o%20Normativa%20BCB); [Manual de Uso da Marca Pix v1.6, 14/5/2025](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/I_manual_uso_marca_pix.pdf)). The rules relevant to pixhist:

- **No composite or derivative names.** “Não é admitido uso do nome Pix em composição com outras palavras com a finalidade de criar novas marcas ou de associar o Pix a outros produtos ou a outras marcas” (Manual, p. 29). “Em nenhuma circunstância, o nome Pix pode ser usado como sufixo ou prefixo para a elaboração de nomes derivativos” (Manual, p. 29). “É expressamente proibido criar qualquer símbolo e/ou logotipo para essas marcas derivadas” (Manual, p. 28).
- **Typography in text.** In running text, write “Pix” with a capital P and lowercase “ix”; all caps is allowed only if the whole text is in caps; do not use italics, underline or quotation marks to highlight the name (Manual, p. 30).
- **No new mark with the Pix name.** The “Uso incorreto” list includes “Não criar uma marca nova utilizando o nome Pix” (Manual, pp. 33–34, item 12).
- **Logo/symbol.** The brand is BCB's exclusive property and the license is for participants (Manual, p. 36); a non-participant cannot use the symbol/logo.
- **“Powered by Pix”.** The message may be used by digital platforms, benefit programs or similar offerings that provide Pix functionalities aggregated to their services; it is forbidden to create one's own mark that offers only the native Pix functionalities, and the use does not dispense compliance with the arrangement rules (Manual, pp. 31–32). A read-only history tool does not “provide Pix functionalities”; it should not use the seal.
- **Participants' advertising and merchant contracts.** The Regulation regulates how participants present the brand in advertising and how they contract merchants for Pix acceptance (Regulamento Pix, arts. 18º–20º); the Manual's “Convivência” and “Preserve a marca” sections cover coexistence with participants' marks and brand preservation (Manual, pp. 35–36). Those rules are addressed to participants, but they show BCB's enforcement posture.

### 4.3 The verdict for the name “pixhist”

“pixhist” is a composite/derivative name built from “pix” + “hist”. Under the Manual's naming rules, that is exactly the kind of use that is **not admitted**: a new mark composed with Pix, with Pix as a prefix (Manual, p. 29). The lowercase “pix” also does not follow the prescribed “Pix” capitalization in text (Manual, p. 30). The project can keep “pixhist” as an internal repository/package identifier, but it should **not** present it as a product brand, logo, domain or company name for a commercial service. For a commercial launch, use a neutral brand and refer to Pix descriptively (“histórico de Pix”, “Pix history”), with a clear disclaimer that pixhist is not a Pix participant and has no link to BCB. Before commercialization, a trademark clearance search is advisable. (The enforceability of the Manual against a non-participant, as distinct from trademark law, is discussed in § 11.)

---

## 5. Marco Civil da Internet (Lei nº 12.965/2014): log retention

### 5.1 Who is a “provedor de aplicações”

Marco Civil art. 15 applies to an **application provider constituted as a legal entity** that carries on the activity in an **organized, professional manner and for economic purposes**: it must keep records of access to applications, under secrecy, in a controlled and secure environment, for **6 months** ([Marco Civil, art. 15º, caput](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2014/lei/l12965.htm)). “Records of access to applications” are defined as the set of information about the **date and time of use of a given internet application from a given IP address** ([Marco Civil, art. 5º, VIII](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2014/lei/l12965.htm)). A self-hosted instance run by an individual for their own data is not a “provider” in that sense; a **hosted service operated by a company** is. The software vendor that only distributes open-source code is not operating the application; the hosted operator is.

### 5.2 Retention, confidentiality and disclosure

The provider must keep access logs for 6 months; a judicial order can extend the obligation to providers not covered by the caput, for specific facts and a determined period ([Marco Civil, art. 15º, §§ 1º–2º](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2014/lei/l12965.htm)). Disclosure to a requesting party requires judicial authorization ([Marco Civil, art. 15º, § 3º](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2014/lei/l12965.htm); [art. 22º](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2014/lei/l12965.htm)). The custody and disclosure of connection/access logs and personal data must preserve intimacy, private life, honor and image ([Marco Civil, art. 10º](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2014/lei/l12965.htm)). Infractions of arts. 10 and 11 are subject to warning, fine of up to 10% of the group's Brazilian revenue, temporary suspension or prohibition of the activities ([Marco Civil, art. 12º](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2014/lei/l12965.htm)).

### 5.3 What pixhist must log — and what it must not

The 6-month duty is about **access logs** (IP + date/time of use), not about transaction content. pixhist should:

- keep a minimal access log for the hosted service (IP, timestamp, account/tenant identifier) for 6 months, confidential, with judicial disclosure only;
- not treat the Pix transaction history as an “access log”; it is personal data under the LGPD, subject to purpose limitation and a separate retention rule;
- not log bank credentials, tokens in clear text, or full request bodies beyond what is necessary; the contract already hashes tokens and stores raw payloads for the owner;
- respect the right to definitive deletion of personal data at the end of the relationship, except for the legal retention of access logs ([Marco Civil, art. 7º, X](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2014/lei/l12965.htm));
- avoid excessive personal data and access logs of other applications without consent ([Marco Civil, art. 16º](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2014/lei/l12965.htm)).

Marco Civil art. 11 also applies Brazilian law to data collected in Brazil or when at least one terminal is in Brazil, including foreign providers offering services to the Brazilian public ([Marco Civil, art. 11º](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2014/lei/l12965.htm)). Hosting abroad does not escape the law.

---

## 6. Código de Defesa do Consumidor (Lei nº 8.078/1990): exposure of a hosted service

### 6.1 Scope

The CDC defines a consumer as any individual or legal entity that acquires or uses a product or service as the **final recipient** ([CDC, art. 2º](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm)), and a service as any activity provided in the consumer market **upon remuneration**, including banking, financial, credit and insurance services ([CDC, art. 3º, § 2º](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm)). A paid hosted pixhist service offered to individuals is squarely within the CDC. A free hosted service is a gray area: the “remuneration” element may be absent, but courts may still find a consumer relationship where the service is offered in the market and there is economic advantage (including indirect monetization); this is flagged in § 11. A self-hosted open-source distribution, without a service relationship, is generally outside the CDC's service-liability rules, though product liability for defective software can be argued.

### 6.2 Strict liability and remedies

The service provider is liable **regardless of fault** for damages caused by defects in the service and by insufficient or inadequate information about its use and risks ([CDC, art. 14º](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm)). The service is defective when it does not provide the safety the consumer can reasonably expect, considering how it is provided, the result and risks reasonably expected, and the time it was provided; new techniques alone do not make it defective; the provider escapes only by proving the defect does not exist or that the consumer/third party was exclusively at fault ([CDC, art. 14º, §§ 1º–3º](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm)). For quality defects, the consumer may choose re-execution, refund, or price reduction ([CDC, art. 20º](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm)).

For pixhist, the practical exposure is: wrong/missing transactions, duplicated entries, stale balances, a failed ingestion that causes the user to miss a payment, or a data breach. The service must not promise completeness, real-time accuracy, or “official statement” status it cannot guarantee; the UI should show provenance (`source`, `ingested_at`, `raw`), and the export should be labeled as a copy of the owner's records, not a bank statement.

### 6.3 Information, offer, withdrawal and abusive clauses

- **Information duty:** clear and adequate information about the service, its characteristics, quality, risks and price ([CDC, art. 6º, III](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm)); the consumer's defense is facilitated, with inversion of the burden of proof when the judge finds the claim plausible or the consumer vulnerable ([CDC, art. 6º, VIII](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm)).
- **Offer binds:** sufficiently precise information or advertising binds the supplier and integrates the contract ([CDC, art. 30º](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm)). A landing page that says “all your Pix in one place, complete and real-time” can become a contractual promise.
- **Right of withdrawal:** for contracts concluded outside the commercial establishment (including online), the consumer may withdraw within **7 days** of signing or receiving the service, with refund ([CDC, art. 49º](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm)).
- **Abusive clauses:** null are clauses that eliminate or attenuate the supplier's liability for defects, transfer responsibilities to third parties, impose mandatory arbitration, or allow unilateral variation of price/contract ([CDC, art. 51º, I, III, VII, X, XIII](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm)). A blanket “we are not responsible for anything” disclaimer will not survive.
- **Data access/correction:** the consumer has access to registrations, files, records and personal data about them, and can demand immediate correction ([CDC, art. 43º](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm)).
- **E-commerce decree:** Decreto nº 7.962/2013 requires clear information about the supplier and the service, facilitated customer service, immediate confirmation, contract conservation, effective security for payment and data, and clear information on the right of withdrawal ([Decreto 7.962/2013, arts. 2º, 4º and 5º](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/decreto/d7962.htm)).

Mitigations: a precise scope of service; status/limitations page; provenance and “not a bank statement” notice; export and cancellation; data correction channel; security program; incident communication; terms that do not disclaim legal liability; and, for B2B customers, a contract that allocates responsibility and SLA. None of this eliminates CDC art. 14 liability; it reduces the chance of a defect and the scope of damages.

---

## 7. Credential-based screen scraping of internet banking

### 7.1 There is no statute expressly authorizing it

Brazilian law has no general statute that says “screen scraping is lawful” or “screen scraping is a crime”. The legality depends on: (i) the bank's authorization/contract; (ii) the data protection basis; (iii) the Open Finance rules if a regulated institution is involved; (iv) criminal law if the access is considered unauthorized; and (v) consumer law. This is why the answer is “restricted/fragile”, not a flat “legal” or “illegal”.

### 7.2 What BCB has said and regulated

BCB's official position is that the regulated sharing model is **consent-based, API-based, and restricted to BCB-authorized institutions**:

- “Somente instituições autorizadas pelo Banco Central podem participar do Open Finance” ([BCB, FAQ “O Open Finance é seguro”](https://www.bcb.gov.br/meubc/faqs/p/o-open-finance-e-seguro)).
- In Open Finance, “o processo é transparente, seguro e realizado exclusivamente pelo app ou site do seu banco”; the data is sent “apenas para o banco que você autorizou”; it does not pass through “nenhum outro ambiente”; the process happens “entre dois bancos por vez”; “somente bancos autorizados pelo BC participam” ([BCB, “Segurança no Open Finance”](https://www.bcb.gov.br/estabilidadefinanceira/seguranca-open-finance)).
- The Open Finance regulation requires the institutions' controls to ensure that the other institutions involved in the sharing **do not have access to the client's credentials** ([Res. Conjunta 1/2020, art. 40º, § 2º, III](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_P.pdf)). The enrollment data that can be shared expressly excludes “as credenciais e outras informações utilizadas com o objetivo de efetuar a autenticação do cliente” ([Res. Conjunta 1/2020, art. 5º, § 4º, I, “c”](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_P.pdf)).
- The Pix API is a participant-side component; participants that offer API functionalities must do so through the API Pix ([Regulamento Pix, arts. 15-A and 15-B](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=1)).

BCB does **not** say, in these sources, “screen scraping by a non-participant is prohibited”. What it says is stronger in practice: the legitimate regulated route is between authorized institutions, in the banks' own apps/sites, without third-party access to credentials. A product that asks the user for their bank password and logs in on their behalf is outside that model. I could not find a BCB norm or statement that expressly names “screen scraping” and prohibits it for non-participants; that absence is recorded in § 11.

### 7.3 Other legal risks of credential-based scraping

- **Bank contract/terms of use.** Internet banking terms typically prohibit sharing passwords and automated access; breach can lead to account blocking and civil liability. I did not audit individual bank contracts; this is standard market practice and should be verified per bank (§ 11).
- **LGPD.** The holder's consent can be a legal basis, but the controller must still comply with purpose limitation, minimization, security and incident duties ([LGPD, arts. 6º, 7º, 46–48](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)). Storing bank passwords is a high-risk security design; the LGPD's security principle and ANPD expectations make it hard to justify.
- **Criminal law.** Penal Code art. 154-A criminalizes invading a computer device “de uso alheio” with the purpose of obtaining, adulterating or destroying data or information **without express or tacit authorization of the device's user**, or installing vulnerabilities for illicit advantage ([CP, art. 154-A](https://www.planalto.gov.br/ccivil_03/decreto-lei/del2848compilado.htm)). The bank is the user/owner of the internet banking system. Access with the account holder's credential but without the bank's authorization is a real legal risk; there is no settled case law for the “consented scraping” fact pattern (§ 11). The penalty is 1–4 years plus fine, increased if there is economic loss, and 2–5 years if confidential information is obtained ([CP, art. 154-A, §§ 1º–3º](https://www.planalto.gov.br/ccivil_03/decreto-lei/del2848compilado.htm)).
- **Consumer law.** If the user shares credentials and suffers a fraud, the bank may invoke the consumer's exclusive fault ([CDC, art. 14º, § 3º, II](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm)); the user's recovery, and pixhist's exposure, become worse.
- **Open Finance circumvention.** A regulated institution that facilitates credential-based access outside the Open Finance APIs risks breaching its own BCB obligations. A non-regulated pixhist does not have that obligation directly, but it should not induce a bank or PSP to breach it.

### 7.4 Conclusion

Credential-based screen scraping of internet banking is **not a lawful, stable connector** for pixhist. It is restricted by the bank's contract, the Open Finance architecture, the LGPD, and the criminal risk of art. 154-A; BCB's public position points exclusively to the authorized, API-based, consent model. pixhist should not implement it. The compliant alternatives are: canonical push, receipts shared by the owner, a PSP's official API/webhook under the PSP's contract, and Open Finance through an authorized participant (as a partner under Res. Conjunta 1/2020, arts. 36º–39º).

---

## 8. What pixhist may do without BCB authorization

On the facts in § 0 and the sources above, pixhist may, **without BCB authorization**:

- store, deduplicate, classify, summarize and export the owner's own Pix records, keyed by `endToEndId`/`rtrId`, with the raw payload retained for provenance;
- receive records via canonical JSON push, Pix receipts shared by the owner, and a PSP's official webhook/API where the PSP's contract permits;
- compute balances, summaries, history and read-only exports for the owner and the owner's agents;
- be self-hosted by the owner, or hosted as a data service, as long as it does not perform any activity in § 9;
- serve as a technology vendor or data partner of a regulated institution, subject to the contract flow-down in § 3 and, for Open Finance, the partner rules in § 1.7;
- refer to Pix descriptively in text, subject to the brand rules in § 10.

It may **not**, without moving into the regulated perimeter: initiate or authorize payments, hold funds, manage payment accounts, issue payment instruments, credential merchants, operate a payment arrangement, join Pix or Open Finance as a participant, or use the Pix brand/logo as a mark.

---

## 9. What would move pixhist inside the regulated perimeter

The following features/activities would require BCB authorization (and, where applicable, Pix/Open Finance admission):

| Feature/activity | Why it is regulated | Instrument |
|---|---|---|
| Sending a payment instruction to a bank/PSP (a “pay” button, scheduled transfer, Pix Automático authorization, automatic debit) | It is payment initiation: a non-account-holding institution commands a payment transaction to the account-holding institution | ITP modality, Res. BCB 80/2021, art. 3º, IV and § 2º; authorization under art. 9º; Pix participant `iniciador`, Regulamento Pix, arts. 23º, IV, and 25; Open Finance participant, Res. Conjunta 1/2020, art. 6º, II |
| Holding funds, electronic money, or managing a payment account | It is the core of the `emissor de moeda eletrônica` / `emissor pós-pago` modalities | Lei 12.865/2013, art. 6º, III, “a”/“c”/“f”; Res. BCB 80/2021, art. 3º, I–II; authorization under art. 9º |
| Enabling merchants to accept Pix, or settling as a creditor against the issuer | It is `credenciamento` | Lei 12.865/2013, art. 6º, III, “e”; Res. BCB 80/2021, art. 3º, III; Res. BCB 150/2021, Annex I, art. 2º, IX (`subcredenciador`) |
| Creating a payment arrangement accepted by multiple payees, with rules and a brand | It is an `arranjo de pagamento` / `instituidor` | Lei 12.865/2013, art. 6º, I–II; Res. BCB 150/2021, arts. 1º–2º; BCB authorization |
| Becoming a Pix participant (direct or indirect) to access DICT/SPI/API Pix as a participant | Pix participation is limited to financial institutions, payment institutions and the National Treasury, with BCB approval | Regulamento Pix, arts. 23º–25º |
| Becoming an Open Finance participant/data receiver | Only institutions authorized by BCB can participate | Res. Conjunta 1/2020, art. 1º and art. 6º |
| Lending, credit, BNPL or assuming credit risk | It is a financial institution activity, outside the payment-institution modalities | Lei 12.865/2013, art. 6º, § 2º; banking regulation; separate BCB authorization |
| Acting as a bank correspondent/payment agent in the institution's name | The institution remains responsible; the agent is contractually and regulatory bound | Lei 12.865/2013, art. 10º; BCB correspondent rules; not a substitute for authorization if the activity is a payment service |

The **partner route** is not “inside” in the same sense: a non-authorized pixhist can be an `entidade parceira` of an authorized Open Finance participant, but the participant remains responsible, the consent is per partner, the data use is purpose-limited, and the contract must comply with Res. Conjunta 1/2020, arts. 36º–39º ([Res. Conjunta 1/2020](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_P.pdf)). That route does not require pixhist itself to be authorized, but it does require a regulated partner and a compliant contract.

---

## 10. Brand-usage constraints for the name and logo

1. **Do not use the Pix symbol/logo.** The brand is BCB's exclusive property; the license is granted only to Pix participants ([Regulamento Pix, art. 16º](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=1); [Manual, p. 36](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/I_manual_uso_marca_pix.pdf)). A non-participant has no license under the Pix Regulation. Do not use the symbol as an app icon, favicon, badge or decorative element.
2. **Do not use “Pix” as a product mark, prefix/suffix, composite name, domain or company name.** The Manual prohibits composite names and derivative names with Pix, and expressly prohibits creating a new mark with the Pix name ([Manual, pp. 29 and 33–34](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/I_manual_uso_marca_pix.pdf)). “pixhist” is a composite/derivative construction; it should not be presented as a brand. Use a neutral product mark and refer to Pix descriptively (“histórico de Pix”, “Pix history”).
3. **Follow the text rules.** Write “Pix” with a capital P and lowercase “ix”; all caps only if the whole text is in caps; no quotes, italics or underline to highlight the name ([Manual, p. 30](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/I_manual_uso_marca_pix.pdf)). Do not write “PIX” or “pix” in running text.
4. **Do not create derived marks/logos.** “Pix Agendado”, “Pix Automático”, “Pix Cobrança” and similar are derived marks with their own rules; do not create symbols/logos for them ([Manual, pp. 28–33](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/I_manual_uso_marca_pix.pdf)).
5. **Do not use “Powered by Pix” for a read-only history tool.** The message is for platforms that offer Pix functionalities aggregated to their services; a history tool does not ([Manual, pp. 31–32](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/I_manual_uso_marca_pix.pdf)). If pixhist later initiates payments through a partner, re-evaluate with counsel.
6. **Do not imply affiliation, endorsement or participant status.** Include a clear notice: pixhist is not a bank, not a payment institution, not a Pix participant, and has no link to Banco Central do Brasil. This is also a CDC information duty ([CDC, art. 6º, III](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm)).
7. **Domain and company name.** Participants are expressly barred from registering a company name, trade name, logo or domain containing Pix ([Regulamento Pix, art. 17º, III](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=1)). A non-participant is not directly covered by that inciso, but using “pix” in a domain/brand to suggest officialness creates trademark/unfair-competition risk ([Lei 9.279/1996, arts. 129, 189 and 195, IV](https://www.planalto.gov.br/ccivil_03/leis/l9279.htm)). Avoid it for a commercial service.
8. **Practical recommendation.** Keep `pixhist` as the repository/package name if needed for continuity, but do not build a logo or a commercial brand around it. For a hosted/commercial service, adopt a neutral name, use “Pix” only in descriptive sentences, and add the non-affiliation notice to the site, the app and the README.

---

## 11. What could not be confirmed from a primary source

- **A BCB norm or official statement that expressly names “screen scraping” and prohibits it for non-participants.** I found the Open Finance rules and official pages that establish the authorized-institution/API/no-credential-sharing model, but not a text using the term “screen scraping” for a non-regulated third party. The conclusion in § 7 is an inference from those sources and from the bank-contract/criminal/LGPD risk, not a quotation of a specific prohibition.
- **The direct statutory inclusion of payment institutions in LC 105/2001.** The law's list (art. 1º, § 1º) does not name payment institutions; their confidentiality duties are stated in BCB rules and in BCB's Open Finance materials. Whether a CMN act has equated them for LC 105 purposes was not confirmed.
- **The enforceability of the Manual's naming rules against a non-participant as a regulatory matter**, as opposed to trademark/unfair-competition law. The Regulation's art. 17 express prohibitions are addressed to participants; art. 16, § 3º says “any type of use” must comply, which supports the broader reading, but I did not find a BCB enforcement decision against a non-participant for a composite name.
- **The INPI registration number/status of the Pix mark and whether it has been formally recognized as “alto renome”.** The Regulation declares BCB's exclusive titularity; the INPI file was not checked.
- **Whether a deep link/pre-filled payment instruction that opens the bank's app counts as ITP initiation.** No BCB guidance on that specific fact pattern was found; the conservative reading is in § 1.4.
- **Whether a free hosted service triggers the CDC.** The CDC's “remuneration” element and the case law on free services were not exhaustively researched; the report treats paid consumer service as covered and free service as a risk.
- **Individual bank internet-banking contracts' credential-sharing clauses.** The report states the standard market practice; each bank's terms should be checked before relying on it.
- **The exact current consolidated version of Res. Conjunta 1/2020 after 2026-12-07.** The report uses the v10 consolidated PDF, which includes Res. Conjunta 21/2026; later amendments may exist.
- **The current status of Res. BCB 80/2021 after version 8 (6/11/2025).** The report uses the BCB consolidated text; later amendments may exist.

---

## 12. Implications for pixhist

### Must

1. **Stay read-only and record-only.** No endpoint that sends a payment instruction, authorizes Pix Automático, schedules a transfer or moves funds. No custody, no payment account, no merchant acceptance. This is the line that keeps pixhist outside the BCB perimeter.
2. **Do not implement credential-based screen scraping.** Use canonical push, receipts, a PSP's official API/webhook under the PSP's contract, or Open Finance through an authorized participant. Never store bank passwords. If a bank offers OAuth/consented APIs, use them.
3. **If using Open Finance, use the partner route or become a participant.** As a non-authorized company, pixhist can only be an `entidade parceira` of an authorized participant (`instituição integradora`), with per-partner express consent, purpose-limited use, deletion at the end, and no acting in the institution's name ([Res. Conjunta 1/2020, arts. 36º–39º](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_P.pdf)); alternatively, it can act exclusively as an **operator** under LGPD art. 5º, VII, in which case the partnership rules do not apply (art. 36º, § 11), but the participant remains responsible and the LGPD still applies. Calling the Open Finance APIs directly as if pixhist were a participant is not compliant.
4. **Accept the outsourcing flow-down when serving regulated institutions.** Contract for BCB access/audit, data segregation, access controls, incident notification, subcontracting notice, exit/transfer/delete, foreign-location conditions, and the institution's monitoring rights ([Res. CMN 4.893/2021, art. 17º](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20CMN&numero=4893); [Res. BCB 85/2021, art. 17º](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=85)). Expect the institution to notify BCB within 10 days of contracting relevant services.
5. **Implement LGPD by design.** Map controller/operator roles; define the legal basis; minimize and mask counterparty data; set retention; encrypt at rest and in transit; hash tokens (already in the contract); keep processing records; provide data-subject rights; notify incidents; handle international transfers ([LGPD, arts. 5º, 6º, 7º, 18, 37, 46–48](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)).
6. **For the hosted service, implement Marco Civil access logs.** Keep IP + timestamp of access for 6 months, confidential, judicial disclosure only; separate access logs from transaction data; honor deletion requests except for the legal retention ([Marco Civil, arts. 7º, X, 10, 15, 16 and 22](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2014/lei/l12965.htm)).
7. **For a consumer-facing hosted service, design for the CDC.** Clear scope and limitations; provenance/raw view; “not a bank statement” notice; 7-day withdrawal; cancellation; data correction; support; no abusive disclaimers; no promise of completeness or real-time accuracy ([CDC, arts. 6º, 14, 20, 30, 43, 49 and 51](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm); [Decreto 7.962/2013](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/decreto/d7962.htm)).
8. **Adopt a brand policy.** No Pix logo/symbol; no composite/derivative mark; “Pix” only descriptively and with the prescribed capitalization; no “Powered by Pix” for a read-only tool; non-affiliation notice ([Regulamento Pix, arts. 16º–17º](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=1); [Manual, pp. 29–33 and 36](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/I_manual_uso_marca_pix.pdf)).
9. **Document the boundary.** Publish a “What pixhist is / is not” page: not a bank, not a payment institution, not a Pix participant, not an Open Finance participant, no custody, no initiation, no credential storage; data sources; limitations; brand notice; contact. Keep an internal regulatory memo with the analysis and review it when adding a connector.

### Must not

- Initiate, authorize or schedule payments; hold funds; manage payment accounts; issue instruments; credential merchants; operate an arrangement; join Pix/Open Finance as a participant without authorization.
- Ask for or store bank passwords; scrape internet banking; circumvent the bank's API/consent model.
- Use the Pix logo, symbol, composite name, domain or “Powered by Pix” in a way that suggests participant status or BCB endorsement.
- Promise “complete”, “official” or “real-time” data beyond what the connectors can prove; hide the source/provenance of an entry.
- Treat the owner's consent as covering the counterparties' personal data or as overriding the bank's security rules.

### Should document

- The connector risk matrix: push (low), receipt (low/medium), PSP webhook/API (medium, contract-dependent), Open Finance partner (medium/high, regulated contract), scraping (prohibited).
- A data-retention schedule: raw payload, normalized entries, access logs (6 months), backups, deletion on owner erasure.
- A subprocessor list and international-transfer map.
- An incident-response plan that covers the institution's notification duty (Res. CMN 4.893/BCB 85), LGPD art. 48, and the partner contract.
- A brand-usage guide for contributors: no Pix logo, no “pixhist” logo, descriptive references only.

---

## Sources

Laws (Planalto, consolidated texts accessed 2026-12-07):

- Lei nº 12.865/2013 — https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/lei/l12865.htm
- Lei Complementar nº 105/2001 — https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp105.htm
- Lei nº 12.965/2014 (Marco Civil) — https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2014/lei/l12965.htm
- Lei nº 8.078/1990 (CDC) — https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm
- Lei nº 13.709/2018 (LGPD) — https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm
- Decreto-Lei nº 2.848/1940 (Código Penal), art. 154-A — https://www.planalto.gov.br/ccivil_03/decreto-lei/del2848compilado.htm
- Lei nº 9.279/1996 (propriedade industrial) — https://www.planalto.gov.br/ccivil_03/leis/l9279.htm
- Decreto nº 7.962/2013 (comércio eletrônico) — https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/decreto/d7962.htm

BCB norms (consolidated texts):

- Resolução BCB nº 80/2021 — https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=80
- Resolução BCB nº 1/2020 (Regulamento Pix) — https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=1
- Resolução BCB nº 150/2021 — https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=150
- Resolução BCB nº 85/2021 — https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=85
- Resolução CMN nº 4.893/2021 — https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20CMN&numero=4893
- Resolução Conjunta nº 1/2020, consolidated v10 — https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_P.pdf
- Instrução Normativa BCB nº 632/2025 (Manual de Uso da Marca v1.6) — https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?numero=632&tipo=Instru%C3%A7%C3%A3o%20Normativa%20BCB
- Manual de Uso da Marca Pix v1.6 (14/5/2025) — https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/I_manual_uso_marca_pix.pdf

BCB official pages:

- FAQ “O Open Finance é seguro” (updated 24/7/2025) — https://www.bcb.gov.br/meubc/faqs/p/o-open-finance-e-seguro
- “Segurança no Open Finance” — https://www.bcb.gov.br/estabilidadefinanceira/seguranca-open-finance
- “Open Finance” — https://www.bcb.gov.br/estabilidadefinanceira/openfinance

---

## Final statement

**Without BCB authorization**, pixhist may be a read-only, record-only aggregation and storage service for the owner's own Pix data, fed by push, receipts, a PSP's official API/webhook, or Open Finance through an authorized participant as a partner; it may summarize and export that data and be self-hosted or hosted. **It moves inside the regulated perimeter** if it initiates or authorizes payments (ITP), holds funds/e-money or manages payment accounts (emissor), enables merchants to accept Pix (credenciador), operates a payment arrangement (instituidor), or joins Pix/Open Finance as a participant; the Open Finance partner route is the compliant path for a non-authorized company, with the `instituição integradora` remaining responsible. **On brand**, pixhist must not use the Pix logo/symbol, must not use “Pix” as a prefix/suffix/composite in a product name, domain or company name (the current name “pixhist” is a composite and should not be presented as a brand), must write “Pix” with the prescribed capitalization in descriptive text, must not use “Powered by Pix” for a read-only history tool, and must state clearly that it is not a Pix participant and has no link to Banco Central do Brasil.
