# Compliance notes for deploying and extending DREX

This is an engineering summary of research done on 2026-12-07. It is not legal advice. A Brazilian
lawyer should confirm the conclusions before anyone sells, hosts or advertises this service.

What the product does is defined by [`docs/CONTRACT.md`](CONTRACT.md); this document only describes
the regulatory consequences of that contract and recommends further work. Anything marked
**Recommendation** is not a feature of the contract. Each claim links to the primary source the
research used; the underlying notes are in [`docs/research/`](research/README.md):
[regulatory perimeter](research/regulatory-perimeter.md), [LGPD](research/lgpd.md),
[Open Finance participation](research/open-finance-participation.md),
[Android capture](research/android-capture.md), [security baseline](research/security-baseline.md),
[Pix receipt rules](research/pix-receipt-rules.md) and [prior art](research/prior-art.md). Laws and
regulations were read in the consolidated texts available on that date; later amendments may exist.

Terms used below:

- **Owner**: the one CPF or CNPJ whose history an instance holds ([contract](CONTRACT.md)).
- **Self-hosted**: the owner runs the server for themselves.
- **Hosted**: someone else (normally a company) runs the server and offers it to owners as a service.
- **Deployer**: whoever runs the server, terminates TLS and owns the disk.

DREX is the product name. "Drex" is also the name Banco Central do Brasil gave its digital real (CBDC)
project; section 6 sets out what that means for anyone publishing under it.

---

## 1. Regulatory perimeter: what the service is and is not

### 1.1 What the contract makes DREX do

DREX ingests records of Pix transactions that already settled, from four sources: canonical JSON
push, the Banco Central API Pix webhook callback sent by the owner's PSP, Open Finance Accounts API
transaction responses, and receipts (comprovantes) shared by the owner. It deduplicates on the
`endToEndId`, keeps the raw payload, and serves read-only history, summaries and exports
([contract](CONTRACT.md)). No endpoint sends a payment instruction, holds funds or opens an account.

### 1.2 Why reading, storing and exporting one's own Pix records needs no Banco Central authorization

| Test | Rule | DREX |
|---|---|---|
| Payment institution | A legal entity that, **adhering to a payment arrangement**, performs one of the listed activities: cash-in/cash-out of payment accounts, executing or facilitating payment instructions, managing payment accounts, issuing instruments, credentialing acceptance, remitting funds, converting money into electronic money ([Lei 12.865/2013, art. 6º, III](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/lei/l12865.htm)) | Adheres to no arrangement and performs none of the activities. A record of a payment that already happened is not an instruction. |
| Electronic money issuer | Manages a prepaid payment account ([Res. BCB 80/2021, art. 3º, I](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=80)) | No account, no funds. |
| Post-paid instrument issuer | Manages a post-paid payment account ([Res. BCB 80/2021, art. 3º, II](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=80)) | No account, no instrument. |
| Credenciador | Enables payees to accept an instrument and settles as creditor against the issuer ([Res. BCB 80/2021, art. 3º, III](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=80)) | Enables no merchant acceptance. |
| Payment initiator (ITP) | Initiates a transaction ordered by the user, commanded by an institution that does not hold the account to the one that does ([Res. BCB 80/2021, art. 3º, IV and § 2º](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=80)) | Commands nothing; it reads records after settlement. |
| Arrangement `instituidor` | Sets the rules of a payment service accepted by more than one payee ([Lei 12.865/2013, art. 6º, I–II](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/lei/l12865.htm); [Res. BCB 150/2021](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=150)) | Sets no payment rules. |
| Pix participant | Participation modalities are limited to financial institutions, payment institutions and the National Treasury, with BCB approval ([Regulamento Pix, arts. 23–25](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=1)) | Not a participant. The API Pix is offered by participants ([Regulamento Pix, arts. 15-A and 15-B](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=1)); receiving the callback as the owner's endpoint leaves the PSP as the regulated party. |
| Open Finance participant | Only institutions authorized by the BCB participate ([Res. Conjunta 1/2020, art. 1º](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_P.pdf); [BCB FAQ](https://www.bcb.gov.br/meubc/faqs/p/o-open-finance-e-seguro)) | Not a participant; see section 4 for how Open Finance data can reach it lawfully. |

Res. BCB 494/2025 rewrote art. 9º of Res. BCB 80/2021 so that a payment institution must be
authorized before it starts providing a payment service, and the transition window for previously
unlicensed issuers ran from 1/5/2026 to 31/5/2026
([Res. BCB 80/2021, arts. 9º and 9º-A](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=80)).
That rule bites only on an entity that is a payment institution in the first place, which DREX
is not ([regulatory perimeter, § 1.2](research/regulatory-perimeter.md)).

### 1.3 Actions that would cross into regulated territory

| Action | Why it is regulated | Instrument |
|---|---|---|
| Sending a payment instruction to a bank or PSP: a "pay" button, a scheduled transfer, a Pix Automático authorization, an automatic debit, a pre-filled instruction the user confirms | It is payment initiation | ITP modality and authorization ([Res. BCB 80/2021, art. 3º, IV and § 2º; art. 9º](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=80)); Pix `iniciador` participation ([Regulamento Pix, arts. 23 and 25](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=1)); Open Finance participation ([Res. Conjunta 1/2020, art. 6º, II](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_P.pdf)) |
| Holding funds or electronic money, managing a payment account | Core of the issuer modalities | [Lei 12.865/2013, art. 6º, III](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/lei/l12865.htm); [Res. BCB 80/2021, art. 3º, I–II](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=80) |
| Enabling merchants to accept Pix, or settling as creditor | It is credenciamento | [Res. BCB 80/2021, art. 3º, III](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=80); [Res. BCB 150/2021](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=150) |
| Creating rules and a brand for a payment service accepted by several payees | It is an arrangement | [Lei 12.865/2013, art. 6º, I–II](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/lei/l12865.htm) |
| Joining Pix (DICT, SPI, API Pix as a participant) | Limited to authorized institutions with BCB approval | [Regulamento Pix, arts. 23–25](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=1) |
| Calling Open Finance transmitter APIs as a data receiver | Only authorized participants receive data | [Res. Conjunta 1/2020, arts. 1º, 2º, IV, and 6º](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_P.pdf) |
| Lending, credit, BNPL | Financial-institution activity | [Lei 12.865/2013, art. 6º, § 2º](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/lei/l12865.htm) |
| Acting as a payment agent or correspondent in an institution's name | The institution stays responsible and the agent is bound | [Lei 12.865/2013, art. 10](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/lei/l12865.htm) |

A deep link that only opens the bank's own app, with no instruction transmitted by DREX, is the
conservative boundary; the BCB has published nothing on that exact pattern (section 9).

### 1.4 Credential scraping is out, though no norm names it

Asking for a bank password and logging in on the owner's behalf is not a lawful, stable connector.
Open Finance requires the institutions' controls to keep other parties from accessing the client's
credentials, and the shareable enrollment data excludes authentication credentials
([Res. Conjunta 1/2020, art. 40, § 2º, III, and art. 5º, § 4º, I, "c"](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_P.pdf)).
The BCB describes the sanctioned route as happening only in the bank's own app or site, between
authorized institutions ([BCB, Segurança no Open Finance](https://www.bcb.gov.br/estabilidadefinanceira/seguranca-open-finance)).
Penal Code art. 154-A punishes invading a device "de uso alheio" without the user's authorization
([CP, art. 154-A](https://www.planalto.gov.br/ccivil_03/decreto-lei/del2848compilado.htm)), and
logging in without the bank's consent carries that risk. The contract has no scraping connector; keep
it that way. The research found no BCB text that uses the term "screen scraping"
([regulatory perimeter, § 7](research/regulatory-perimeter.md)).

### 1.5 Selling to a bank or payment institution

Regulated institutions that contract "relevant" data-processing, storage or cloud services, SaaS
included, must vet the provider and remain responsible for it
([Res. CMN 4.893/2021, arts. 12–14](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20CMN&numero=4893));
payment institutions follow the parallel [Res. BCB 85/2021](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=85).
These rules do not require the vendor to be authorized. They flow down by contract: data locations,
transmission and storage security, segregation and access control, transfer and deletion at exit,
subcontracting notice, **BCB access to contracts, data, backups and access codes**, and 30 days'
notice before interruption under a resolution regime
([Res. CMN 4.893/2021, art. 17](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20CMN&numero=4893)).
The institution notifies the BCB within 10 days of contracting
([art. 15](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20CMN&numero=4893)).
A DREX serving only owners directly is outside these resolutions.

---

## 2. LGPD in the two deployment modes

### 2.1 Position at a glance

| Topic | Self-hosted by the owner | Hosted as a service |
|---|---|---|
| Does the LGPD apply? | Not when a natural person processes for exclusively private, non-economic purposes ([LGPD, art. 4º, I](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)). Yes for a company owner or any business use. | Always for the operator of the service. |
| Roles | Business use: the owner is the controller; a VPS or support provider that processes on the owner's behalf is the operator. | The owner is the controller of their history; the service is the operator of ingestion, storage, reading and export, and the controller of its own purposes (accounts, billing, security logs, analytics) ([LGPD, art. 5º, VI–VII; art. 39](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)). |
| Encarregado (DPO) | Required of a controller ([art. 41](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)) unless small agent | Required for the service's own purposes unless small agent ([Res. CD/ANPD 2/2022, art. 11](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-2-de-27-de-janeiro-de-2022); [Res. CD/ANPD 18/2024](https://www.in.gov.br/en/web/dou/-/resolucao-cd/anpd-n-18-de-16-de-julho-de-2024-572632074)) |
| Incident notice | Controller, if in scope | Owner (controller) notifies; service (operator) informs the owner; service notifies for its own purposes |
| Impact assessment | Business use: screen for high risk | Recommended, in practice expected (2.9) |
| Small-agent regime | A professional or company owner may qualify | Possible only if not high-risk processing |

The subsections below give the detail behind each row.

### 2.2 The household exemption and when it is lost

The exemption needs three things together: a natural person, exclusively private purposes, and no
economic purpose ([LGPD, art. 4º, I](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)).
The ANPD confirms that the law applies once processing is not exclusively private or has an
economic purpose ([ANPD, guia para fins acadêmicos, p. 33](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/web-guia-anpd-tratamento-de-dados-para-fins-academicos.pdf/@@download/file)),
and the small-agent regulation repeats the carve-out
([Res. CD/ANPD 2/2022, art. 1º, sole paragraph](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-2-de-27-de-janeiro-de-2022)).
The [LGPD note](research/lgpd.md) reads the exemption as lost when the person:

- uses the history in a profession or business (MEI, freelancer, shop, rentals, invoicing);
- charges for access, takes sponsorship, sells or licenses the data;
- publishes the history or shares it outside the private circle;
- hosts it for others, even relatives and even for free;
- uses it to decide about third parties (credit, collection, reputation).

A company owner never has the exemption, because art. 4º, I requires a natural person. The operator
of a hosted service never has it either: it processes the data to provide a service. The owner's
private purpose does not shield the operator, and "the LGPD does not apply to DREX" must not
appear in hosted-service marketing. The note's reading of a natural person using a hosted service is
its own interpretation; the ANPD has no guidance on that case (section 9). Outside the LGPD, the
constitutional protection of privacy and civil liability for damage still apply to counterparties'
data ([LGPD note, § 1.3](research/lgpd.md)).

### 2.3 Controller and operator roles

The ANPD assigns roles per operation: the same organization can be controller of one and operator of
another, and data-subject rights are exercised against the controller, with the operator assisting
([ANPD, guia de agentes de tratamento](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia-orientativo-para-definicoes-dos-agentes-de-tratamento-de-dados-pessoais-e-do-encarregado)).
An operator that breaks the law or the controller's lawful instructions is treated as a controller for
liability ([LGPD, art. 42, § 1º, I](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)).

- **Self-hosted.** Distributing the software does not make its author an operator. Remote support
  with access, managed hosting or telemetry does: an operator for what it accesses, a controller for
  what it decides to collect ([LGPD note, § 2.2](research/lgpd.md)).
- **Hosted.** The owner decides what to ingest, how long to keep it and whom to share it with; the
  service processes on those instructions. Analytics, marketing or model training on owners' or
  counterparties' data are the service's own purposes and need their own basis. Where the service
  imposes essential choices (a mandatory retention period, sharing with partners), joint control may
  arise and the contract must say who decides what
  ([ANPD, guia de agentes](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia-orientativo-para-definicoes-dos-agentes-de-tratamento-de-dados-pessoais-e-do-encarregado)).
  A data processing agreement covers instructions, confidentiality, security, sub-operators, incident
  notice, rights support, deletion or return, audit and international transfer.

### 2.4 Legal bases

| Data | Basis | Notes |
|---|---|---|
| Owner's own data in a hosted service | Contract ([LGPD, art. 7º, V](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)); legal obligation (II) for tax or court orders; legitimate interest (IX) for security | Consent (I) only for optional purposes such as marketing or training, unbundled and revocable ([art. 8º](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)) |
| Counterparty with a contract with the owner (customer, supplier, tenant) | Contract (V) | Only what execution or collection needs |
| Counterparty with no contract (friend, family, stranger) | Legitimate interest (IX) with a documented test ([art. 10](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)) | The ANPD test has three phases: purpose, necessity, balancing with safeguards; if inconclusive, use another basis ([ANPD, guia de legítimo interesse](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia_orientativo_hipoteses_legais_tratamento_de_dados_pessoais_legitimo_interesse)) |
| Collection or chargeback defense | Credit protection (X), narrowly | A Pix is a payment, not credit |
| Evidence for a dispute | Regular exercise of rights (VI) | Keep the specific records, not the whole archive |
| Data that reveals a sensitive trait | Art. 11 only ([LGPD, art. 11](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)) | Never legitimate interest |
| Child or adolescent counterparty | [Art. 14](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm) | Best interest; parental consent for a child |

Mass consent from counterparties is not workable, and sharing with another controller needs specific
consent unless another basis applies
([LGPD, art. 7º, § 5º; art. 8º, § 4º](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)).
The LGPD note judges legitimate interest defensible for the core financial history with minimization,
and weak for full documents, free-text descriptions, broad sharing and AI training. There is no ANPD
precedent for counterparties with no contract (section 9).

### 2.5 Sensitive data in descriptions and names

Financial data is not on the closed list of sensitive data
([LGPD, art. 5º, II](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)).
The ANPD's incident rule lists "financial data" as a risk criterion separate from sensitive data
([Res. CD/ANPD 15/2024, art. 5º](https://www.in.gov.br/en/web/dou/-/resolucao-cd/anpd-n-15-de-24-de-abril-de-2024-556243024)).
Any processing that **reveals** a sensitive trait and can harm the subject falls under the sensitive
regime ([LGPD, art. 11, § 1º](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)).
In DREX that happens through `description` ("consulta médica", "terapia") and through counterparty
names and keys (a church, a party, a union). A masked CPF combined with name, bank, amount and date
still identifies a person and is personal data
([LGPD, art. 5º, I](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm));
masking reduces risk but is not anonymization.

The contract stores `description` and counterparty fields as received, searches them with `q`, and
keeps the original payload in `raw` ([contract](CONTRACT.md)). **Recommendation**
([LGPD note, § 4.3](research/lgpd.md)): warn users that descriptions can reveal health or belief, do
not analyze free text or feed it to analytics or training without an art. 11 basis, and add a way to
redact it.

### 2.6 Data-subject rights and deadlines

| Right ([LGPD, art. 18](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)) | What the contract offers | Gap |
|---|---|---|
| Confirmation and access (I, II) | `GET /v1/owner`, `/v1/pix`, `/v1/pix/{id}`, `/v1/log`, `/v1/export` | No channel for counterparties |
| Correction (III) | Entries are never edited. `merged` only fills `null` fields and never overwrites `direction`, `amount_cents`, `occurred_at` or `kind`. The owner can remove a wrong entry with `DELETE /v1/pix/{e2e_id}?account_id=…` so that a correct one can be ingested in its place | No way to correct or redact one field (a name, a document, a description) while keeping the entry |
| Anonymization, blocking, deletion (IV, VI) | Remove one entry (`DELETE /v1/pix/{e2e_id}?account_id=…`), purge one account (`DELETE /v1/accounts/{id}?purge=1`), or erase the owner (`DELETE /v1/owner`); see 2.7 for what erasure reaches | No blocking; no anonymization |
| Portability (V) | `GET /v1/export` as `jsonl`, `csv`, `json`, `sqlite` | The ANPD has not set a format |
| Information on sharing, refusal, revocation, objection (VII–IX, § 2º) | None | Needs a privacy policy and consent flows in hosted mode |
| Review of automated decisions ([art. 20](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)) | Not applicable while DREX makes no decision (section 3.4) | Needed if scoring or flags are added |

Deadlines: simplified confirmation or access at once; a complete statement within 15 days
([LGPD, art. 19](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)). A small
agent may give the simplified statement within 15 days and has double time, 30 days, for the complete
one ([Res. CD/ANPD 2/2022, arts. 14 and 15](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-2-de-27-de-janeiro-de-2022)).
Other rights have no statutory deadline: they are free, and a controller that cannot act at once must
give its reasons ([LGPD, art. 18, §§ 3º–5º](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)).
The ANPD's general regulation of rights was still pending in the first half of 2026
([ANPD, balanço da agenda regulatória](https://www.gov.br/anpd/pt-br/assuntos/regulacao/agenda-regulatoria-1/agenda-regulatoria-2025-2026/balanco-agenda-regulatoria-2025-2026-01-2026.pdf/@@display-file/file)).
The LGPD note recommends a 15-day internal target.

In hosted mode a counterparty asks the owner (the controller). **Recommendation**: a privacy channel
that forwards requests to the owner and logs them, plus search help through `counterparty_document`
and `q`, which the contract already supports.

### 2.7 Retention and erasure

Processing ends when the purpose is met, the period ends, consent is revoked or the ANPD orders it;
the data is then deleted unless a listed exception applies
([LGPD, arts. 15–16](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)).

- **What the contract does.** Entries are never edited; what a source wrote stays as written. The
  owner can take things away but never rewrite them: remove one entry, purge one account with its
  history and unconfirmed entries, or erase the whole owner. Otherwise history is kept until the owner
  removes it ([contract](CONTRACT.md)).
- **What erasure reaches.** For owner erasure and account purge the rows go at once, then the server
  scrubs the SQLite file: the database runs with `secure_delete` on, and the server checkpoints the WAL
  and runs `VACUUM`. If another connection is reading the file, the scrub cannot finish; the server
  answers `204` without waiting and retries in the background with growing pauses, never blocking
  requests while it waits, and resumes a scrub left pending at startup. An export never keeps a read
  transaction open while a slow client reads, so a stalled download cannot hold a scrub back. This
  covers the SQLite file only. Copies in backups, filesystem snapshots, and copy-on-write or flash
  storage are the deployer's to handle ([contract](CONTRACT.md)).
- **Removing one entry is lighter.** It relies on `secure_delete` and a passive checkpoint and runs
  no `VACUUM` ([contract](CONTRACT.md)). The security note warns that SQLite can leave deleted data
  in free pages and in the WAL until it is checkpointed and vacuumed
  ([security note, § 5.3](research/security-baseline.md); [SQLite WAL](https://www.sqlite.org/wal.html)),
  so do not describe a single removal as a scrub of the file; only owner erasure and account purge
  promise that.
- **Pix rules set no number.** The participant must keep receipts available "durante o período
  estabelecido na regulação em vigor"
  ([Requisitos Mínimos v7.3, p. 16](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf#page=16)),
  and the 2020 BCB FAQ points to "legislação pertinente"
  ([BCB, Perguntas Frequentes Pix, 2020 copy, item 5.12](https://bibliotecas.sebrae.com.br/chronus/ARQUIVOS_CHRONUS/bds/bds.nsf/b84e6b61f73e3d6c4d3f15112eff9138/$File/30331.pdf)).
  Do not hard-code a five-year period and attribute it to Pix.
- **Masking as received.** A receipt may print the CPF "mascarado ou não"; the CNPJ appears in full
  in the manual's examples ([Requisitos Mínimos v7.3, p. 16](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf#page=16)).
  The contract stores a counterparty document exactly as received and never validates it
  ([contract](CONTRACT.md)), so an unmasked CPF printed by a bank is stored unmasked.
- **Outside the SQLite file.** Backups, snapshots, copy-on-write and flash storage, proxy logs,
  downloaded exports and copies held by agents are not covered by any deletion. Incident records must
  be kept for 5 years
  ([Res. CD/ANPD 15/2024, art. 10](https://www.in.gov.br/en/web/dou/-/resolucao-cd/anpd-n-15-de-24-de-abril-de-2024-556243024)).

**Recommendations** ([LGPD note, §§ 6.3–6.4](research/lgpd.md)): a per-entry redaction (tombstone) of
`counterparty.*`, `description` and `raw` that keeps `e2e_id`, `account_id`, amount, time, direction,
kind and `refund_of`, with an audit trail, so a counterparty's request does not force removing the
whole entry; masking counterparty CPFs by default; making `raw` opt-in; an owner-configured retention
period; and a written backup-expiry period.

### 2.8 Incident reporting

| Item | Rule | Source |
|---|---|---|
| When | An incident that may significantly affect rights and involves at least one of: sensitive data, data of children, adolescents or elderly people, **financial data**, authentication data, data under legal secrecy, large-scale data | [Res. CD/ANPD 15/2024, art. 5º](https://www.in.gov.br/en/web/dou/-/resolucao-cd/anpd-n-15-de-24-de-abril-de-2024-556243024) |
| ANPD | 3 working days from knowing that personal data was affected; a sector-specific deadline in law prevails | [art. 6º](https://www.in.gov.br/en/web/dou/-/resolucao-cd/anpd-n-15-de-24-de-abril-de-2024-556243024) |
| Subjects | 3 working days, plain language | [art. 9º](https://www.in.gov.br/en/web/dou/-/resolucao-cd/anpd-n-15-de-24-de-abril-de-2024-556243024) |
| Supplement | 20 working days | [art. 6º, § 3º](https://www.in.gov.br/en/web/dou/-/resolucao-cd/anpd-n-15-de-24-de-abril-de-2024-556243024) |
| Small agent | Doubled: 6 and 40 working days, with exceptions | [art. 6º, § 8º](https://www.in.gov.br/en/web/dou/-/resolucao-cd/anpd-n-15-de-24-de-abril-de-2024-556243024); [Res. 2/2022, art. 14, II](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-2-de-27-de-janeiro-de-2022) |
| Record | 5 years, including incidents not reported | [art. 10](https://www.in.gov.br/en/web/dou/-/resolucao-cd/anpd-n-15-de-24-de-abril-de-2024-556243024) |
| Operator | Informs the controller without undue delay; reporting is the controller's duty | [ANPD FAQ](https://www.gov.br/anpd/pt-br/assuntos/comunicacao-de-incidentes-de-seguranca-cis) |

Because "financial data" is a listed criterion, a leak of a DREX database is likely to be
reportable. Proof that the data was unintelligible (encryption) weighs in the assessment
([LGPD, art. 48, § 3º](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)).
Fines reach 2% of Brazilian revenue, capped at R$ 50 million per infraction
([LGPD, art. 52](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)).
**Recommendation**: the hosted service's contract with owners sets an operator-to-controller notice of
24 to 48 hours, so the owner can meet the 3-day deadline ([LGPD note, § 7.4](research/lgpd.md)).

### 2.9 Impact assessment (RIPD)

There is no general duty. The ANPD **may** order one
([LGPD, art. 38](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)), including
when processing rests on legitimate interest ([art. 10, § 3º](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm))
and after an incident ([Res. CD/ANPD 15/2024, art. 8º](https://www.in.gov.br/en/web/dou/-/resolucao-cd/anpd-n-15-de-24-de-abril-de-2024-556243024)).
The best available yardstick for "high risk" is large scale or significant impact **plus** one of:
emerging technology, automated decisions or profiling, sensitive data, or data of children,
adolescents or elderly people
([Res. CD/ANPD 2/2022, art. 4º](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-2-de-27-de-janeiro-de-2022)).
The RIPD regulation was still on the ANPD agenda in the first half of 2026
([balanço](https://www.gov.br/anpd/pt-br/assuntos/regulacao/agenda-regulatoria-1/agenda-regulatoria-2025-2026/balanco-agenda-regulatoria-2025-2026-01-2026.pdf/@@display-file/file)).
**Recommendation**: a hosted service writes one anyway (financial data, possibly revealed sensitive
data, third parties, AI export, international transfer) and reviews it whenever a connector, an AI
integration or a hosting country changes.

### 2.10 Small-agent regime

Small agents include micro and small companies, startups and natural persons acting as controller or
operator ([Res. CD/ANPD 2/2022, art. 2º, I](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-2-de-27-de-janeiro-de-2022)).
The relief is lost by high-risk processing, revenue above the statutory limits, or belonging to a group
above them ([art. 3º](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-2-de-27-de-janeiro-de-2022)).
The relief: simplified processing records (art. 9º), an optional encarregado with a contact channel
instead (art. 11), a simplified security policy (art. 13), doubled deadlines (art. 14), and the 15-day
simplified statement (art. 15). The agent must prove its status within 15 days if asked (art. 5º). The
ANPD publishes a security guide with a checklist for small agents
([ANPD, guia de segurança para ATPP](https://www.gov.br/anpd/pt-br/centrais-de-conteudo/materiais-educativos-e-publicacoes/guia-orientativo-sobre-seguranca-da-informacao-para-agentes-de-tratamento-de-pequeno-porte)).
A hosted DREX at scale, with AI export, may count as high risk and lose the relief.

### 2.11 Checklist: self-hosted by the owner

Household use (a natural person, private and non-economic, [LGPD, art. 4º, I](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)):

- [ ] Confirm the use stays household: no business use, charging, publication, hosting for others, or
      decisions about third parties.
- [ ] Keep counterparties' data private even though the LGPD does not apply (2.2).
- [ ] Do not send exports to a commercial AI service believing the exemption follows the data (3.2).

Business use, or any company owner:

- [ ] Treat the owner as controller; check eligibility for the small-agent regime (2.10, [Res. CD/ANPD 2/2022](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-2-de-27-de-janeiro-de-2022)).
- [ ] Record the legal bases per data category (2.4); art. 11 or redaction for revealed sensitive data (2.5).
- [ ] Keep a processing record, a contact channel and a security policy (simplified if a small agent).
- [ ] Sign a processing agreement with any VPS or support provider that can reach the data.
- [ ] Answer rights requests within the deadlines in 2.6.
- [ ] Have an incident plan matching 2.8.

Both:

- [ ] Leave the server on loopback behind a TLS reverse proxy. **Contract**: loopback is the default bind.
- [ ] Set `DREX_ADMIN_TOKEN`. **Contract**: the server refuses to start without it when `DREX_HOST` is not loopback or `DREX_PUBLIC_URL` is set. On a loopback instance without it, `POST /v1/owners` is open only to direct local callers: it answers `403` to any request that came through a proxy (`Forwarded` or `X-Forwarded-*`) or names a non-loopback `Host` ([contract](CONTRACT.md)).
- [ ] Put the database, its WAL and SHM files, exports and backups on an encrypted volume (section 8). Erasure scrubs the SQLite file only; snapshots and copy-on-write or flash storage are yours.
- [ ] One `drx_read_` token per agent, revoked when the agent is retired. **Contract**: labels, `last_used_at`, `DELETE /v1/tokens/{id}`.
- [ ] Use `DELETE /v1/accounts/{id}?purge=1` when the consent or purpose behind an account ends, and expire backups that still hold it.
- [ ] Remove a wrong entry with `DELETE /v1/pix/{e2e_id}?account_id=…`; if its source is faulty, hostile or leaked, rotate the account's ingest token or disconnect the account, or the source can push the entry again (section 8.2).

### 2.12 Checklist: hosted as a service

- [ ] Document roles: owner as controller of the history; the service as operator of it and controller of its own purposes.
- [ ] Data processing agreement with owners (2.3), with an operator-to-controller incident notice of 24 to 48 hours.
- [ ] Privacy policy covering purposes, bases, retention, sharing, sub-processors, transfers, rights and channel ([LGPD, art. 9º](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)).
- [ ] Appoint and publish an encarregado, or a channel if a small agent ([Res. CD/ANPD 18/2024](https://www.in.gov.br/en/web/dou/-/resolucao-cd/anpd-n-18-de-16-de-julho-de-2024-572632074)).
- [ ] Processing record ([art. 37](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)); documented legitimate-interest test for counterparties; RIPD.
- [ ] Never market "the LGPD does not apply".
- [ ] No analytics, training or marketing on owners' or counterparties' data without its own basis.
- [ ] Rights desk that forwards counterparty requests to owners and logs them; owners act through entry removal, account purge or owner erasure (2.6).
- [ ] **Recommendation**: per-field redaction, `raw` opt-in, default masking (2.7).
- [ ] Written retention and backup-expiry schedule; state what erasure does not reach (backups until expiry, snapshots, copy-on-write or flash storage, downloaded exports, agent copies).
- [ ] Incident playbook: contain, assess, report within 3 working days, keep the record 5 years (2.8).
- [ ] International transfer inventory and mechanism for every sub-processor and agent (section 3).
- [ ] Access logs kept for 6 months (section 5.2).
- [ ] Consumer-law terms if offered to consumers (section 5.3).
- [ ] Set `DREX_ADMIN_TOKEN`; the server refuses to start without it on a non-loopback host or with a public URL (section 8).

---

## 3. Exporting history to an AI agent

### 3.1 What the contract provides

- A `drx_read_` token can call every `GET` under its owner and nothing else. Tokens are shown once,
  stored as SHA-256 hashes, labelled, and revocable. `GET /v1/tokens` lists the read tokens with
  `last_used_at`, which moves only on a request that token actually authenticated
  ([contract](CONTRACT.md)).
- `GET /v1/agent` is a static manifest describing the service, the schema and the read endpoints.
- `GET /v1/export` returns the whole filtered history as `jsonl`, `csv`, `json` or `sqlite`. `jsonl`
  and `csv` hold history entries only; `csv` has no `raw` column and prefixes a cell that starts with
  `=`, `+`, `-`, `@`, tab or carriage return with `'`, so a spreadsheet does not run a payer's message
  as a formula. `json` adds owner, accounts and open unconfirmed entries. The `sqlite` file holds that
  owner's rows, every unconfirmed row of the exported accounts with its link, and no tokens. `raw`
  is returned only by `GET /v1/pix/{id}` and by exports called with `include_raw=1`; `csv` never
  carries it. Filters (`account_id`, `from`, `to`, `direction`, …) narrow the export.
- `GET /v1/pix/{id}` also returns `linked_unconfirmed`, the unconfirmed entry the history entry
  confirmed; for Open Finance that can carry the counterparty's full document and bank.
- Read tokens do not expire. A read token can fetch `raw` and `linked_unconfirmed` through
  `GET /v1/pix/{id}`.

### 3.2 International transfer

A transfer abroad needs one of the art. 33 grounds: adequacy, standard or specific clauses, specific
and prominent consent, or the others listed
([LGPD, art. 33](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)). Res.
CD/ANPD 19/2024 adds the details
([Res. CD/ANPD 19/2024](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-19-de-23-de-agosto-de-2024)):

- a transfer includes **making access available** to another agent (art. 3º, III), so an agent abroad
  calling the API is a transfer;
- it needs both a legal basis and a valid mechanism (art. 9º), limited to the minimum necessary;
- the controller publishes a document in Portuguese describing the transfer (art. 17, § 2º) and
  supplies the clauses to a subject within 15 days (art. 17, § 1º);
- standard clauses must be adopted whole and unaltered (art. 16), and contracts had to incorporate
  them by 23/08/2025 ([ANPD news, 23/08/2024](https://www.gov.br/anpd/pt-br/assuntos/noticias/resolucao-normatiza-transferencia-internacional-de-dados)).

The EU, the three non-EU EEA countries and EU bodies were recognized as adequate on 26/01/2026
([Res. CD/ANPD 32/2026](https://www.in.gov.br/web/dou/-/resolucao-n-32-de-26-de-janeiro-de-2026-683334547)).
The ANPD list showed no adequacy decision for the United States on 2026-12-07
([ANPD, regulamentações](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd)).

| Scenario | Exporter | Mechanism |
|---|---|---|
| Owner downloads an export and hands it to an agent | The owner, if in the LGPD's scope | Adequacy (EU), clauses, consent or another art. 33 ground |
| Agent abroad calls the API of a hosted instance with a read token | The hosted service, as operator, for the owner | Clauses with the agent provider, or consent; token scoped to the agent |
| Hosted service's own sub-processors abroad (cloud, e-mail, AI) | The service | Clauses; public sub-processor list |

A household owner is outside the transfer rules, but a commercial agent that receives the data is
subject to the LGPD in its own right
([LGPD, art. 3º](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm);
[Res. 19/2024, art. 7º](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-19-de-23-de-agosto-de-2024)).

### 3.3 What the read-only token and the local export change

- **Local export** (a file the owner downloads, or `sqlite3 drex.db` on the owner's machine) moves
  the transfer decision to the owner. DREX can warn but cannot delete the copy afterwards.
- **Read token** keeps the agent on the API: it cannot ingest, remove, purge or mint tokens, can be
  revoked, and its use is visible through `last_used_at`. It does not reduce what the agent can read:
  every entry, `raw` and linked unconfirmed entries.
- **Minimization** is the requirement that does the work: send the narrowest filter
  (`account_id`, `from`, `to`), use `include_raw=0`, and prefer `/v1/summary` when totals are enough
  ([Res. 19/2024, art. 9º](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd/resolucao-cd-anpd-no-19-de-23-de-agosto-de-2024)).
- **Open Finance-sourced data** is different: a partner entity must not reshare data obtained under a
  partnership, by contract or business model
  ([Res. Conjunta 1/2020, art. 38, XIII](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf)).
  An owner's own agent and a third party's product look the same to a read token
  ([Open Finance note, § 8.4](research/open-finance-participation.md)).

**Recommendations** ([LGPD note, § 14](research/lgpd.md)): read-token expiry and per-account or
per-period scope; an audit log of exports; a notice in `/v1/agent` that the agent is responsible for
its own compliance and must not re-identify, resell or train on the data; agent contracts that forbid
training and retention beyond the purpose unless the owner consents specifically.

### 3.4 Automated decisions

A subject may ask for review of decisions taken solely by automated processing that affect their
interests, including profiling for credit or consumption, and is owed information on criteria
([LGPD, art. 20](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)). The
ANPD consulted from 06/11/2024 to 24/01/2025 and published Nota Técnica 12/2025; no final
regulation existed on 2026-12-07
([ANPD news](https://www.gov.br/anpd/pt-br/assuntos/noticias/anpd-apresenta-resultados-da-tomada-de-subsidios-sobre-tratamento-automatizado-de-dados-pessoais)).
The note records that the LGPD does not expressly require human review; it is guidance, not a rule
([NT 12/2025, p. 39](https://www.gov.br/anpd/pt-br/acesso-a-informacao/participacao-social/outras-acoes/documentos/ts-06-2024-nt-12-2025-consolidacao-das-contribuicoes.pdf/@@display-file/file)).

Deduplication on `e2e_id`, automatic confirmation of unconfirmed entries (a link only, which can
depend on arrival order, section 8.2), summaries and logs are deterministic or descriptive and decide
nothing about anyone's interests. An agent that uses the
export to deny credit, flag fraud or profile a counterparty is the controller of that decision. If
DREX itself adds scoring, categorization with effects, or fraud flags, it must explain criteria,
offer review and contestation, and include them in the RIPD ([LGPD note, § 11](research/lgpd.md)).

---

## 4. Open Finance

### 4.1 Who may receive Open Finance data

- A **data receiver** is a participating institution
  ([Res. Conjunta 1/2020, art. 2º, IV](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf)),
  and participants are BCB-authorized institutions
  ([art. 1º and art. 6º](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf);
  [BCB FAQ](https://www.bcb.gov.br/meubc/faqs/p/os-bancos-e-instituicoes-que-participam-do-open-finance)).
- Authorization and **Directory registration** are separate steps; registration requires proof of
  authorization ([Open Finance Brasil, Como participar](https://openfinancebrasil.org.br/como-participar/);
  [Res. BCB 32/2020](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=32)).
- A voluntary participant must also offer a transmitter interface (reciprocity)
  ([Res. Conjunta 1/2020, art. 4º, V, and art. 6º, § 3º](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf)).
- An unauthorized company can receive data only as the **entidade parceira** of an **instituição
  integradora**, a participant data receiver, under a partnership contract. Since Res. Conjunta
  21/2026 this covers transaction data from other institutions
  ([Res. Conjunta 1/2020, art. 36](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf);
  [Res. Conjunta 21/2026](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20Conjunta&numero=21)).
- An entity acting **exclusively as LGPD operator** for a participant is outside the partnership
  regime ([art. 36, § 11](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf)).
- An "aggregator" that is not itself authorized and registered as receiver cannot pass on a right to
  receive data ([Open Finance note, § 5.5](research/open-finance-participation.md)).

### 4.2 Realistic paths for an independent product, by burden

| | A. Owner-supplied data | B. Operator for a participant | C. Entidade parceira | D. Become a participant |
|---|---|---|---|---|
| What it is | Receipts, canonical push, the owner's PSP webhook; no Open Finance | White-label or back-end processing on a participant's instructions ([art. 36, § 11](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf)) | Partnership with an integrator that obtains multi-bank data and passes it on ([art. 36](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf)) | BCB authorization, Directory, certificates, certification ([Como participar](https://openfinancebrasil.org.br/como-participar/)) |
| BCB authorization | No | No | No | Yes |
| Directory, ICP-Brasil certificates, FAPI and functional certification | No | No (participant's) | No (integrator's) | Yes |
| Governance cost share | No | No | No | Yes |
| Annual check by a CVM-registered auditor | No | No | Yes ([arts. 37, § 5º, and 38, XX](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf)) | Participant audits |
| Own use of the data | Owner's data, LGPD | None; the controller decides | Within the consented purpose | Yes, within Open Finance rules |
| Automatic multi-bank feed | No | Depends on the controller | Yes | Yes |

The [Open Finance note](research/open-finance-participation.md) recommends A first, C if automatic
multi-bank aggregation is wanted, B for B2B white-label, and D only with capital and a compliance team.

Participant costs, for scale: OpenID Foundation FAPI 1 certification is US$ 1,000 per new deployment
for members and US$ 5,000 for non-members, charged separately for OP and RP
([OIDF fees](https://openid.net/certification/fees/)); the governance cost share runs from 0.0010% to
7.0000% of the monthly total by net-equity tier
([IN BCB 485/2024, annex I](https://www.legisweb.com.br/legislacao/?id=461489);
[Res. BCB 400/2024, art. 14](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=400));
governance spending was R$ 162 million in 2025
([Open Finance Brasil, Relatório Anual 2025](https://openfinancebrasil.org.br/wp-content/uploads/2026/10/Open-Finance-Brasil-Relatorio-Anual-2025-PT.pdf));
production certificates must be ICP-Brasil, priced by each certification authority
([Padrão de Certificados 3.0](https://openfinancebrasil.atlassian.net/wiki/spaces/OF/pages/2127298593)).

### 4.3 What a partner entity must do

From [Res. Conjunta 1/2020, arts. 36–39, as rewritten by Res. Conjunta 21/2026](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf):

| The integrator (participant) | The partner (DREX on path C) |
|---|---|
| Identifies the client and obtains express consent **for each partner**, in its own environment (art. 36, §§ 8º–9º), naming the partner clearly (art. 38-A, I) | Processes only for the consented purpose, and deletes when it ends (art. 36, § 7º; art. 38, XVI) |
| Vets the partner before signing, with a CVM-registered auditor (art. 37, § 5º), then annually (art. 38, XX) | Accepts the annual auditor check, monitoring, and BCB access to contracts, data, audit reports and access codes (art. 38, V, VII) |
| Is responsible for the sharing and the data (art. 39) | Notifies subcontracting and incidents (art. 38, VI, X) |
| Gives the BCB monitoring information (art. 38-B) | Must not act in the integrator's name (art. 36, § 5º, III) or use names typical of SFN/SPB institutions (art. 36, § 5º, IV) |
| Can be told by the BCB to suspend or end the partnership (art. 52) | Must not subdelegate (art. 38, XII), reshare (XIII), or reverse-engineer transaction data (XVII) |
| Partnerships existing when Res. Conjunta 21/2026 was published: partner list to the BCB by 2026-12-01 (art. 52-A) | Cloud processing cannot be the object of the partnership (art. 38, § 1º, III) |

Consent itself must be for set purposes, not by adhesion contract, pre-ticked box or presumption, and
revocable at any time; participants keep consent and revocation records for 5 years
([arts. 10, 15 and 49](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf)).
Only data pertinent to the purpose may be shared (art. 12), so a Pix history product should ask for
account transactions, not the full Open Finance scope. Three consent layers coexist: the Open Finance
sharing consent, the per-partner consent (both taken by the integrator), and the partner's own LGPD
notice and basis ([Open Finance note, § 6.4](research/open-finance-participation.md)).

### 4.4 Why the contract stores Open Finance rows as unconfirmed entries and offers account purge

The Open Finance Accounts API 2.5.1 transaction record carries the institution's own `transactionId`
and no `endToEndId`
([Accounts API 2.5.1 OpenAPI](https://raw.githubusercontent.com/OpenBanking-Brasil/all-services-repo/main/api_accounts_-_open_finance_brasil/2.5.1.yaml);
[api-accounts swagger](https://raw.githubusercontent.com/OpenBanking-Brasil/api-accounts/main/swagger.yaml)).
The contract's identity is the `endToEndId`, so an Open Finance Pix row becomes an **unconfirmed
entry**, outside `/v1/pix`, `/v1/log` and `/v1/summary`, unless its `transactionId` already has the
`e2e_id` shape. DREX never mints an id for it. It is linked automatically when a history entry with
the same account, direction, amount and São Paulo civil day, and no contradicting counterparty
document, arrives from another source, or manually. Documents are compared after removing
punctuation: two unmasked documents of different lengths contradict (a CPF is not a CNPJ), a pair
with a masked one and a different length is not comparable and does not contradict, and with equal
lengths mask characters are wildcards ([contract](CONTRACT.md)). Confirmation is only a link: it writes nothing
into the history entry, and what the Open Finance row knows (the counterparty's full document and
bank) is read through `linked_unconfirmed` on `GET /v1/pix/{id}`. Automatic links are never
re-evaluated, so they can depend on arrival order; the owner unlinks with
`DELETE /v1/unconfirmed/{id}/confirm`, and removing a history entry reopens its linked unconfirmed
entry ([contract](CONTRACT.md)). Using `transactionId` as a stand-in key would break cross-source
dedup ([prior art, § 8.1](research/prior-art.md)). Rows that are not `PIX` or not
`TRANSACAO_EFETIVADA` are rejected; unknown fields in the rows are tolerated and kept in `raw`.

Purge exists because a partner must process only for the consented purpose and delete when it ends,
and consent can be revoked at any time
([Res. Conjunta 1/2020, arts. 15 and 36, § 7º](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf);
[LGPD, arts. 15 and 18](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)).
`DELETE /v1/accounts/{id}?purge=1` removes the account, its history entries and its unconfirmed
entries at once and scrubs the SQLite file; copies in backups, snapshots, and copy-on-write or flash
storage remain the deployer's (section 2.7; [contract](CONTRACT.md)). Two limits follow from the
contract text:

- purge works per account, so it also erases entries that reached that account through receipts or
  push. An account fed by Open Finance should not double as the home of other sources the owner wants
  to keep;
- the contract has no consent object (consent id, integrator, purpose, validity, revocation).
  **Recommendation**: add one before going live on path C, as the Open Finance note advises
  ([§ 8.1](research/open-finance-participation.md)).

For a CNPJ owner, the same-owner rule matches the 8-character root, but Open Finance consent is given
per client and representative. `holder_document` proves document consistency, not the signer's power
to bind the company ([Open Finance note, § 8.1](research/open-finance-participation.md)).

---

## 5. Bank secrecy, access logs and consumer law for a hosted service

### 5.1 Bank secrecy (LC 105/2001)

The secrecy duty binds **financial institutions** in a closed list
([LC 105/2001, art. 1º, § 1º](https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp105.htm)); DREX is
not one. Disclosure with the **express consent** of the interested parties is not a breach
([art. 1º, § 3º, V](https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp105.htm)). When the owner exports
a statement or shares a receipt, the bank's duty is not engaged; DREX's processing falls under the
LGPD. When a bank or PSP transmits data to DREX, the bank needs its own basis: the regulated
consent in Open Finance, or its contract with the holder otherwise
([regulatory perimeter, § 2.3](research/regulatory-perimeter.md)). The owner's consent does not cover
counterparties' data (section 2.4). Payment institutions are not named in the LC 105 list; their
confidentiality duties come from BCB rules such as
[Res. BCB 85/2021, art. 14](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=85),
and the BCB says Open Finance sharing is protected by bank secrecy and the LGPD
([BCB FAQ](https://www.bcb.gov.br/meubc/faqs/p/o-open-finance-e-seguro)).

### 5.2 Internet access logs (Marco Civil)

An application provider that is a legal entity acting in an organized, professional, economic way must
keep **access records** (date and time of use from an IP address) for **6 months**, under secrecy, in
a controlled environment
([Marco Civil, arts. 5º, VIII, and 15](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2014/lei/l12965.htm)).
Disclosure needs a court order (art. 15, § 3º; art. 22). Users are entitled to definitive deletion at
the end of the relationship, except for this legal retention (art. 7º, X). Brazilian law applies to
foreign providers offering service to the Brazilian public (art. 11), and arts. 10 and 11 breaches can
cost up to 10% of the group's Brazilian revenue (art. 12).

| Mode | Duty |
|---|---|
| Self-hosted by an individual | Not a provider in the art. 15 sense |
| Hosted by a company | Keep IP, timestamp and tenant for 6 months, separate from transaction data |

The server writes no request log; if one is added it must never contain a bearer token or the token
segment of a webhook path ([contract](CONTRACT.md)). The 6-month access log is therefore the
deployer's job, normally at the reverse proxy, which must also redact `/v1/hooks/{ingest_token}`
(section 8). The access log is not the Pix history; the history follows the LGPD rules in section 2.

### 5.3 Consumer law

A paid hosted service offered to individuals is a consumer service
([CDC, arts. 2º and 3º, § 2º](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm)). A free
one is a grey area (section 9). Exposure:

- **Strict liability** for defects and for insufficient information about use and risks
  ([CDC, art. 14](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm)): missing or duplicated
  entries, a failed ingest that hides a payment, a breach.
- **Information duty**, with reversal of the burden of proof when the consumer is vulnerable
  ([art. 6º, III and VIII](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm)).
- **Advertising binds** ([art. 30](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm)).
- **7-day withdrawal** for online contracts ([art. 49](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm)).
- **Void clauses**: excluding liability for defects, mandatory arbitration, unilateral price changes
  ([art. 51](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm)).
- **Access and correction** of records about the consumer ([art. 43](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm)).
- **E-commerce decree**: supplier identity, support, confirmation, security, withdrawal information
  ([Decreto 7.962/2013](https://www.planalto.gov.br/ccivil_03/_ato2011-2014/2013/decreto/d7962.htm)).

The contract already exposes provenance: `source`, `ingested_at`, `raw`, and unconfirmed entries kept
apart from the history ([contract](CONTRACT.md)). The receipt and statement rules bind Pix
participants; a DREX log or export is not the bank's statement or an official comprovante and must
be labelled as a copy of the owner's records
([Requisitos Mínimos v7.3, p. 10](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/IV_RequisitosMinimosparaExperienciadoUsuario.pdf#page=10);
[receipt rules, § 7](research/pix-receipt-rules.md)).

### 5.4 Claims a hosted offer must not make

Because advertising binds, these claims are unsafe:

| Claim | Why not |
|---|---|
| "Every Pix arrives automatically" | The API Pix webhook notifies only Pix associated with a `txid` ([API Pix OpenAPI](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml)), and it depends on the owner's PSP offering API Pix credentials ([prior art, § 4.1](research/prior-art.md)). Open Finance rows carry no `endToEndId`. Receipts arrive one at a time. |
| "Complete" or "official" history | The sources above are partial; the Registrato Pix report lists keys, not transactions ([BCB, Registrato](https://www.bcb.gov.br/meubc/registrato)). |
| "Real-time" | No connector guarantees delivery; the API Pix specification does not guarantee webhook delivery ([contract](CONTRACT.md)). |
| "The first multi-bank Pix aggregator" or "the first to give AI agents your bank data" | Bank apps already show other banks' transactions ([Santander](https://www.santander.com.br/blog/para-voce/integre-outros-bancos-novo-app-santander/)), PFMs import them through Open Finance ([Organizze](https://ajuda.organizze.com.br/hc/pt-br/articles/34229891699475-Web-Conex%C3%A3o-Banc%C3%A1ria-O-que-%C3%A9-a-Conex%C3%A3o-Banc%C3%A1ria-no-Organizze)), and MCP access exists ([Organizze MCP](https://developers.organizze.com.br/remote-mcp.html); [Pierre MCP](https://docs.pierre.finance/api-services/mcp-server.md)). |
| "The first to key on `endToEndId`" | B2B reconciliation already uses it ([Lerian Matcher](https://matcher.lerian.studio/pix)). The prior-art search found no self-hosted, owner-scoped, `endToEndId`-keyed Pix ledger; "we found none" is not "none exists". |

---

## 6. Brand

### 6.1 The rules for the word Pix

- The Pix brand is the exclusive property of the BCB, licensed temporarily, non-exclusively and
  non-transferably **to Pix participants** only. Any use must follow the Regulation and the brand
  manual ([Regulamento Pix, art. 16 and § 3º](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=1)).
- Participants may not register a company name, trade name, logo or domain containing Pix
  ([art. 17, III](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=1)).
  A non-participant has no licence at all.
- The manual in force is version 1.6 of 14/5/2025
  ([IN BCB 632/2025](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?numero=632&tipo=Instru%C3%A7%C3%A3o%20Normativa%20BCB);
  [Manual de Uso da Marca Pix v1.6](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/I_manual_uso_marca_pix.pdf)):
  - Pix may not be combined with other words to create new marks, nor used as a prefix or suffix for
    derivative names (p. 29); no symbol or logo for derived marks (p. 28); "Não criar uma marca nova
    utilizando o nome Pix" (pp. 33–34);
  - in running text, "Pix" with capital P and lowercase "ix"; all caps only when the whole text is in
    caps; no italics, underline or quotation marks for emphasis (p. 30);
  - "Powered by Pix" is for platforms that offer Pix functionality aggregated to their services
    (pp. 31–32);
  - educational or informative uses such as "Palestras Pix" or "Conhecendo o Pix" are admitted
    ([Android note, § 5.5](research/android-capture.md)).
- Trademark law backs this: exclusive use of a registered mark
  ([Lei 9.279/1996, art. 129](https://www.planalto.gov.br/ccivil_03/leis/l9279.htm)), the crime of
  imitating it in a confusing way (art. 189, I), and unfair competition (art. 195, IV). The INPI has
  recognized Pix as a "marca de alto renome", which extends its protection from financial services
  (class 36) to all 45 classes; the BCB says the INPI will refuse third-party applications that contain
  elements of the Pix mark ([BCB, 23/06/2026](https://www.bcb.gov.br/en/pressdetail/2675/nota);
  [Lei 9.279/1996, art. 125](https://www.planalto.gov.br/ccivil_03/leis/l9279.htm)).

These rules still apply in full: DREX describes Pix history, so "Pix" appears in its descriptions and
never in its name, icon or domain.

### 6.2 The Banco Central's Drex

**The name.** On 2023-08-07 the BCB announced that its central bank digital currency (CBDC) project,
until then called Real Digital, is named Drex, with a logo the BCB designed: "d" and "r" for Real
Digital, "e" for eletrônico, "x" for connection and the distributed-ledger technology, "dando
continuidade à família de soluções do BC iniciada com o Pix"
([BCB, nota de 07/08/2023](https://www.bcb.gov.br/detalhenoticia/17946/nota);
[Valor Investe, 07/08/2023](https://valorinveste.globo.com/mercados/brasil-e-politica/noticia/2023/08/07/banco-central-anuncia-drex-novo-nome-e-marca-do-real-digital.ghtml)).
The BCB called Drex the official name of the Brazilian digital currency, to be used in all its
communication about it ([BCB, 11/08/2023](https://www.bcb.gov.br/detalhenoticia/706/noticia)).

**Status on 2026-12-07.** What the BCB itself publishes:

- its Drex page still describes, in the future tense, a platform reached through an authorized
  intermediary such as a bank ([BCB, Drex](https://www.bcb.gov.br/estabilidadefinanceira/drex));
- the pilot page marks phase 1 and phase 2 of the Piloto Drex as closed ("Encerrada"), with the
  phase 2 report "em construção" ([BCB, Piloto Drex](https://www.bcb.gov.br/estabilidadefinanceira/piloto-drex));
- its FAQ says there is still no date for launching Drex to the population
  ([BCB, FAQ Drex, item 4](https://www.bcb.gov.br/en/financialstability/faq-drex));
- its 2026–2029 strategic plan, announced on 24/12/2025, lists "desenvolvimento do Drex e
  tokenização de ativos" among the deliveries of the cycle
  ([BCB, 24/12/2025](https://www.bcb.gov.br/detalhenoticia/20984/noticia)).

The press reports more than that. In August 2025 the BCB's Drex coordinator told Valor that the next
phase would set the distributed ledger aside and first deliver a solution for reconciling liens on
collateral (reconciliação de gravames), in 2026
([Valor, 07/08/2025](https://valor.globo.com/financas/criptomoedas/noticia/2025/08/07/exclusivo-drex-abandonara-blockchain-na-proxima-fase-para-entregar-solucao-em-2026.ghtml)).
In August 2026 Valor, citing sources in the financial market, reported the project on hold since the
pilot's second phase ended in November 2025 and not expected to resume before 2027
([Valor, 31/08/2026](https://valor.globo.com/publicacoes/especiais/meios-de-pagamento/noticia/2026/08/31/drex-trava-e-setor-privado-assume-o-protagonismo.ghtml)).
The research found no BCB publication that confirms either report (section 9).

**Brand-use rules.** None found. Pix has a regulation article and a brand manual (6.1); for Drex the
research found neither. The BCB site search for "marca Drex" and "manual de uso da marca" returned
nothing on 2026-12-07; the FAQ's link to "Drex's branding specifics" leads to the naming note, which
describes the logo and sets no rules ([BCB, Drex, the new Brazilian CBDC](https://www.bcb.gov.br/en/pressdetail/2488/nota));
the pilot regulation, Res. BCB 315/2023 as amended by Res. BCB 382/2024 and 423/2024, has no rule on
the name or logo ([Res. BCB 315/2023](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=315)).

**INPI.** The BCB holds two marks with the word Drex, both in class 36 ("seguros; negócios
financeiros; negócios monetários; negócios imobiliários"), read in the INPI's
[pePI search](https://busca.inpi.gov.br/pePI/) by holder (BCB's CNPJ) and by mark, with data updated
to 01/12/2026 (RPI 2917):

| Process | Mark | Kind | Filed | Specification | Status |
|---|---|---|---|---|---|
| 931428572 | DREX BY BANCO CENTRAL DO BRASIL | Mixed (word and figure) | 07/08/2023 | Bank clearing, banking, internet and mobile banking, e-wallet payment services, electronic funds transfer (also by blockchain), financial settlement, card payment processing, crypto-asset exchange and transfer | Registered on 24/04/2025 (RPI 2833), in force until 24/04/2035 |
| 935892850 | Drex | Word | 21/08/2024 | Administração financeira | Merit examination stayed since 24/03/2026 (RPI 2881) pending process 933915713, a third party's mixed mark "DEX" in class 36 that awaits an appeal against its refusal |

The INPI has already refused third-party applications on these grounds:

| Process | Mark | Class | Refused | Ground |
|---|---|---|---|---|
| 931519497 | DREX PAGAMENTOS | 36 | 17/06/2025 (RPI 2841) | Reproduces or imitates registration 931428572, DREX BY BANCO CENTRAL DO BRASIL (art. 124, XIX) |
| 931744954 | drex365 | 36 | 08/07/2025 (RPI 2844) | Reproduces with an addition the expression DREX (art. 124, XIV, imitation of a currency of the Union), and registration 931428572 (art. 124, XIX) |
| 932936695 | Drex Imóveis | 36 | 19/08/2025 (RPI 2850) | False indication of origin (art. 124, X) |
| 933363877 | DREX LEILÕES | 35 | 19/08/2025 (RPI 2850) | False indication of origin (art. 124, X) |

The articles are those of [Lei 9.279/1996](https://www.planalto.gov.br/ccivil_03/leis/l9279.htm). Other
holders have DREX marks in force outside finance: bicycles in class 12, commerce in class 35 and
cosmetics in class 3, among others.

### 6.3 What publishing as DREX means

The owner chose the name DREX knowing that it is the Banco Central's name for its digital real. DREX
is a product in the same field, payments and finance, and its subject is Pix, another BCB product. The
risk is that users, the INPI, a court or an app store read DREX as a Banco Central product, and it
bites in these places:

- **Trademark registration.** An application for DREX in a related class can be opposed within 60
  days of publication ([Lei 9.279/1996, art. 158](https://www.planalto.gov.br/ccivil_03/leis/l9279.htm))
  and refused as an imitation of a registered mark for identical, similar or related services
  (art. 124, XIX), as an imitation of the currency of the Union (art. 124, XIV), or as a false
  indication of origin (art. 124, X); the INPI has done all three to "Drex" applications (6.2).
- **Use without registration.** The holder may protect the integrity and reputation of its mark
  (art. 130, III); imitating a registered mark in a way that can cause confusion is a crime (art. 189,
  I), using another's signs so as to create confusion is unfair competition (art. 195, IV), and the
  injured party may claim damages for acts that create confusion between services (art. 209).
- **App stores.** Google Play does not allow apps that imply a relationship with an entity that does
  not exist, including through titles and icons ([Play Impersonation](https://support.google.com/googleplay/android-developer/answer/9888374)).
- **Consumer law.** Advertising that can mislead consumers about the nature or origin of a service is
  prohibited ([CDC, arts. 6º, IV, and 37, § 1º](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm)).

The decision and this risk are the owner's. What lowers the risk:

- the non-affiliation notice (6.5) everywhere the product names itself;
- an original icon and logo; never the BCB's logos, the Drex logo or the Pix symbol;
- never describing DREX as a digital real, a currency, a CBDC or a BCB solution;
- legal review and an INPI search before any public launch, covering composite marks and every class
  the product will be offered in, not only the exact word searched here.

If DREX later works as an Open Finance partner, its name must also avoid words typical of SFN/SPB
institutions such as "banco"
([Res. Conjunta 1/2020, art. 36, § 5º, IV](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf)).

### 6.4 What the app and the site may show

| May | May not |
|---|---|
| An original icon and logo | The Pix symbol or logo, as icon, favicon, badge or decoration ([Manual, p. 36](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/I_manual_uso_marca_pix.pdf)); the Drex logo or any BCB logo ([Lei 9.279/1996, art. 189, I](https://www.planalto.gov.br/ccivil_03/leis/l9279.htm); [Play Impersonation](https://support.google.com/googleplay/android-developer/answer/9888374)) |
| "Pix" in descriptive body text ("histórico de Pix", "Pix history") with correct capitalization | "Pix" in the app name, icon, domain or company name, or in any composite ([Manual, pp. 29, 33–34](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/I_manual_uso_marca_pix.pdf)) |
| A plain-text list of supported sources, without logos | Bank logos or names in the icon, title or screenshots ([Play Impersonation](https://support.google.com/googleplay/android-developer/answer/9888374); [Play IP](https://support.google.com/googleplay/android-developer/answer/9888072)) |
| The name DREX together with the non-affiliation notice (6.5) | "Powered by Pix" ([Manual, pp. 31–32](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/I_manual_uso_marca_pix.pdf)) |
| Exports labelled as a copy of the owner's records | A layout presented as the bank's comprovante or statement ([receipt rules, § 7](research/pix-receipt-rules.md)) |
| | Any claim of being official, a bank, a payment institution or an Open Finance participant ([Play Impersonation](https://support.google.com/googleplay/android-developer/answer/9888374)) |
| | Any suggestion that DREX is the digital real, a CBDC or a BCB product ([CDC, art. 37, § 1º](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm); [Play Impersonation](https://support.google.com/googleplay/android-developer/answer/9888374)) |

### 6.5 Non-affiliation notice

Put it everywhere the product names itself: on the site, in the app (about screen and store listing)
and in the README. The content follows the
[regulatory perimeter note, § 10](research/regulatory-perimeter.md), the CDC information duty
([CDC, art. 6º, III](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm)) and section 6.3:

> DREX é um software independente que guarda o histórico de Pix do próprio titular. Não é o Drex do
> Banco Central do Brasil nem o real digital, e não tem vínculo com o Banco Central do Brasil. Não é
> banco, instituição de pagamento, participante do Pix nem participante do Open Finance, não inicia
> pagamentos e não tem vínculo com qualquer banco. Drex é o nome do projeto de moeda digital do Banco
> Central do Brasil, e Pix é marca de titularidade exclusiva do Banco Central do Brasil. Os registros
> exibidos são cópias fornecidas pelo titular e não substituem o comprovante ou o extrato do banco.

> DREX is independent software that keeps an owner's own Pix history. It is not Banco Central do
> Brasil's Drex or the digital real, and it has no affiliation with Banco Central do Brasil. It is not
> a bank, a payment institution, a Pix participant or an Open Finance participant, it does not
> initiate payments, and it is not affiliated with any bank. Drex is the name of Banco Central do
> Brasil's digital currency project, and Pix is a mark owned exclusively by Banco Central do Brasil.
> The records shown are copies supplied by the owner and do not replace the bank's receipt or
> statement.

---

## 7. Android and Google Play

### 7.1 Capture methods

| Method | Play status | Why |
|---|---|---|
| Share sheet (`ACTION_SEND`, `ACTION_SEND_MULTIPLE`) for `text/plain`, `application/pdf`, `image/*`; the app turns a PDF or image into text on the phone | **Safe** | User-initiated, no special permission; content arrives by per-URI grant ([Android, receive data](https://developer.android.com/develop/ui/compose/sharing/receive); [per-URI permissions](https://developer.android.com/training/permissions/restrict-interactions#uri)) |
| User-picked file import (SAF) | **Safe** | No broad storage permission ([per-URI permissions](https://developer.android.com/training/permissions/restrict-interactions#uri)) |
| Server-side connectors (canonical push, PSP webhook, Open Finance) | **Safe** | No Android permission; the phone only reads the server |
| `NotificationListenerService` | **Conditional, high risk** | A sensitive capability under purpose-based, discretionary review ([Play, sensitive permissions](https://support.google.com/googleplay/android-developer/answer/16558241)); the published allowed examples are notification management, not financial extraction ([Play Protect guidance](https://developers.google.com/android/play-protect/warning-dev-guidance)); Android 15 redacts OTP notifications for untrusted listeners and the exempting permission is not available to ordinary apps ([Android 15 changes](https://developer.android.com/about/versions/15/behavior-changes-all#otp-redaction); [RECEIVE_SENSITIVE_NOTIFICATIONS](https://developer.android.com/reference/android/Manifest.permission#RECEIVE_SENSITIVE_NOTIFICATIONS)); ignored in work profiles ([NLS reference](https://developer.android.com/reference/android/service/notification/NotificationListenerService)) |
| SMS permissions | **Not viable** | Restricted to default SMS, Phone or Assistant handlers; "SMS-based money management" is a discretionary exception with a declaration ([Play, SMS and Call Log](https://support.google.com/googleplay/android-developer/answer/10208820)) |
| `AccessibilityService` | **Not acceptable** | Reserved for disability tools or declared, approved non-tool uses ([Play, AccessibilityService](https://support.google.com/googleplay/android-developer/answer/10964491)); apps must respect other apps' `FLAG_SECURE` ([Play, Device and Network Abuse](https://support.google.com/googleplay/android-developer/answer/16559646)) |

Sideloading does not rescue the last three: Play Protect blocks installs from internet sources
(browsers, messaging apps, file managers) of APKs that declare notification-listener, `RECEIVE_SMS`,
`READ_SMS` or accessibility ([Play Protect guidance](https://developers.google.com/android/play-protect/warning-dev-guidance)),
and Android 13+ hides accessibility settings for such apps until the user allows restricted settings
([Android Help](https://support.google.com/android/answer/12623953)). Screenshots or `MediaProjection`
are no better, since Play requires respecting `FLAG_SECURE`, and Nubank users report that its app
blocks screenshots ([Nubank community](https://comunidade.nubank.com.br/sugestoes-ideias/post/sugestao-salvar-comprovante-em-pdf-ou-png-utKaacOjhwePnOh)).

The contract fits the share sheet. `POST /v1/ingest/receipt` takes only the **text** of a receipt,
as `text/plain` or JSON, capped at 64 KB inside the 2 MB body limit; any other content type is
`415 unsupported_media_type`. The server reads no file format: no PDF parsing, no OCR. The Android app
extracts a PDF's text layer or recognizes an image's text on the device and sends `"ocr":true` when
the text came from recognition ([contract](CONTRACT.md)). `?dry_run=1` lets the app show the parsed
entry before storing it, but only with the owner token: an ingest token is write-only and is refused a
dry run. The research could not confirm which MIME type each bank app shares (section 9).

### 7.2 Declarations a Play release needs

| Item | What to declare | Source |
|---|---|---|
| Financial features declaration | Required of every app, even one with no financial features. There is no Brazil-specific section in the Financial Services policy. The Android note's assessment: "Other" under Support services fits a read-only viewer best; confirm in Play Console | [Play, Financial Services](https://support.google.com/googleplay/android-developer/answer/9876821); [Financial features declaration](https://support.google.com/googleplay/android-developer/answer/13849271) |
| Data safety form | Financial info: purchase history, user payment info (bank account numbers), other financial info. Personal info: name, user IDs, CPF/CNPJ, counterparty names and documents. The app sends the receipt's text to the server, not the file; declare Files and docs only if a file itself leaves the device. Sending data to the owner's own server is still "collection"; on-device extraction and OCR alone are not. "Sharing" only for real third parties (an external analytics or LLM provider). Encrypted in transit; deletion available. | [Play, Data safety](https://support.google.com/googleplay/android-developer/answer/10787469) |
| Privacy policy | In the store listing and inside the app; financial data and government ID numbers never publicly disclosed | [Play, User Data](https://support.google.com/googleplay/android-developer/answer/10144311) |
| Prominent disclosure and consent | In-app, before collection the user would not expect (for example notification access), separate from the privacy policy | [Play, User Data](https://support.google.com/googleplay/android-developer/answer/10144311) |
| Account deletion | If accounts can be created in the app: an in-app path and a web URL in Play Console; delete all account data; "disconnect" or "freeze" is not deletion. The server side is `DELETE /v1/owner` ([contract](CONTRACT.md)); the app must also clear its tokens and cache | [Play, account deletion](https://support.google.com/googleplay/android-developer/answer/13327111) |
| Permissions or Accessibility declaration | Only if SMS or accessibility were requested, which they should not be | [Play, declare permissions](https://support.google.com/googleplay/android-developer/answer/9214102) |

Brazil's own distribution page covers merchant verification, the Digital ECA and age ratings, not Pix
([Play, distributing in Brazil](https://support.google.com/googleplay/android-developer/answer/6223646)).
Token storage on the phone is in section 8.

---

## 8. Security baseline

**Owner** column: **Contract**, already required by [`docs/CONTRACT.md`](CONTRACT.md); **Deployer**,
the reverse proxy, host or disk; **Later**, an improvement not yet in the contract. The OWASP API
Security Top 10 2023 ([OWASP](https://owasp.org/API-Security/editions/2023/en/0x11-t10)) is the
reference list; the BCB's Pix security manual asks participants to prevent its risks
([Manual de Segurança do SFN, Vol. II, v6.01](https://www.bcb.gov.br/content/estabilidadefinanceira/cedsfn/Manual%20de%20Seguran%C3%A7a%20do%20SFN%20-%20Vol.II%20-%20v6.01.pdf)).

### 8.1 Controls

| Control | Why | Owner |
|---|---|---|
| Tokens shown once, stored as SHA-256 hashes; three scopes (owner, read, ingest) | Broken authentication and function-level authorization ([OWASP API2, API5](https://owasp.org/API-Security/editions/2023/en/0x11-t10)) | Contract |
| Every query scoped to the token's owner; an ingest token writes to exactly one account | Object-level authorization ([OWASP API1](https://owasp.org/API-Security/editions/2023/en/0x11-t10)) | Contract |
| Ingest tokens are write-only: responses never echo stored data (`confirms` and `confirmed_by` omitted, `entry` holds only what that request parsed) and `dry_run` is refused with `403` | A leaked ingest token must not read history ([OWASP API3](https://owasp.org/API-Security/editions/2023/en/0x11-t10)) | Contract |
| `GET /v1/tokens` lists read tokens only; ingest tokens are managed per account (rotate, disconnect); `last_used_at` moves only on a request the token authenticated | Token inventory that cannot be spoofed | Contract |
| Unknown fields in DREX's own bodies and query strings rejected; payloads defined by other specifications (API Pix callback, Open Finance rows) tolerate unknown fields and keep them in `raw`; server-owned fields never set by ingest | Mass assignment ([OWASP API3](https://owasp.org/API-Security/editions/2023/en/0x11-t10)) without breaking on specification updates | Contract |
| Idempotency on `(e2e_id, account_id)`; same id with another amount or direction is `conflict` | Replay defense; the API Pix callback defines no nonce or signature ([API Pix OpenAPI](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml)) | Contract |
| Holder-document check on accounts and ingest items | Rejects data from someone else's account | Contract |
| Body limit of 2 MB on every route, enforced while reading, whatever `Content-Length` says; receipt text ≤ 64 KB; batch ≤ 1000 items; `limit` ≤ 500; `413 payload_too_large` | Resource consumption ([OWASP API4](https://owasp.org/API-Security/editions/2023/en/0x11-t10)) | Contract |
| Receipts accepted as text only (`text/plain` or JSON); any other content type is `415`; the server parses no PDF and does no OCR, and has no runtime dependencies ([README](../README.md)) | A PDF parser can turn a few hundred kilobytes of hostile input into gigabytes of memory; a service holding the whole history is the wrong place for that risk when the client can extract the text ([OWASP API10](https://owasp.org/API-Security/editions/2023/en/0x11-t10)) | Contract; extraction is the Android app's, on the phone |
| `Cache-Control: no-store` and `X-Content-Type-Options: nosniff` on every response | Financial data must not be cached or content-sniffed ([OWASP API8](https://owasp.org/API-Security/editions/2023/en/0x11-t10)) | Contract |
| CSV export prefixes cells starting with `=`, `+`, `-`, `@`, tab or carriage return with `'` | Counterparty-controlled strings reach spreadsheets ([security note, SH5](research/security-baseline.md)) | Contract |
| Control characters and Unicode bidirectional controls in `/v1/log` and `drex log` output replaced with `?` | The text goes to terminals and the fields come from third parties; bidirectional controls can make a line display differently from what it contains | Contract |
| Loopback bind by default; TLS and webhook mTLS terminate at the proxy | The app must not be reachable directly, or proxy identity headers can be forged ([security note, § 3.4](research/security-baseline.md)) | Contract |
| `DREX_ADMIN_TOKEN` mandatory; the server refuses to start without it when `DREX_HOST` is not loopback or `DREX_PUBLIC_URL` is set. Without it, `POST /v1/owners` answers `403` to any request that came through a proxy or names a non-loopback `Host` | Strangers must not create owners on a reachable instance, including a loopback instance put behind a proxy without the rest of the configuration ([security note, M1](research/security-baseline.md)) | Contract; choosing and guarding the value is the Deployer's |
| The server writes no request log; any log added later must exclude bearer tokens and the webhook path token | A capability URL in a log is a leaked credential | Contract |
| Erasure (owner, account purge) removes rows at once, then scrubs the file: `secure_delete` on, WAL checkpoint, `VACUUM`; while a reader holds the file, retried in the background with growing pauses without blocking requests, and resumed at startup; exports hold no read transaction open against a slow client | Deleted rows otherwise linger in free pages and the WAL ([SQLite PRAGMA](https://www.sqlite.org/pragma.html)) | Contract for the SQLite file; backups, snapshots, copy-on-write and flash storage are the Deployer's |
| Removing one entry: `secure_delete` plus a passive checkpoint, no `VACUUM` | Lighter than erasure; see 2.7 for what may remain in the WAL | Contract |
| Owner can remove one entry, rotate an account's ingest token or disconnect the account, or purge it | Remedies for a faulty or compromised ingest source (8.2) | Contract |
| No endpoint fetches a URL; ingest is push-only | Server-side request forgery ([OWASP API7](https://owasp.org/API-Security/editions/2023/en/0x11-t10)) | Contract |
| TLS 1.3 preferred, 1.2 minimum; AEAD forward-secret suites; HSTS; no 0-RTT on POST | [OWASP TLS cheat sheet](https://cheatsheetseries.owasp.org/cheatsheets/Transport_Layer_Security_Cheat_Sheet.html); API Pix requires TLS 1.2+ with forward secrecy ([Manual de Padrões v2.10.0, § 3.1](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf)) | Deployer |
| Webhook on a dedicated hostname with client-certificate verification against the pinned PSP chain (`ssl_verify_client on` in nginx, `require_and_verify` in Caddy); identity headers overwritten | API Pix webhooks travel over mTLS ([Manual de Padrões, § 3.1, item 9](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf)); [nginx](https://nginx.org/en/docs/http/ngx_http_ssl_module.html); [Caddy](https://caddyserver.com/docs/caddyfile/directives/tls) | Deployer |
| Proxy access log redacts `/v1/hooks/{ingest_token}` and keeps IP plus timestamp for 6 months in hosted mode | Default proxy logs record the full URI; Marco Civil (section 5.2) | Deployer |
| Rate limits per token and IP | Resource and business-flow abuse ([OWASP API4, API6](https://owasp.org/API-Security/editions/2023/en/0x11-t10)) | Deployer at the proxy; **Later** in the app (the contract has no `429`) |
| Database directory `0700`; database, WAL, SHM and exports `0600` | Local disclosure ([OWASP API8](https://owasp.org/API-Security/editions/2023/en/0x11-t10)) | Deployer |
| Encryption at rest (8.4) | Stolen disk or backup; encryption weighs in incident assessment ([LGPD, art. 48, § 3º](https://www.planalto.gov.br/ccivil_03/_ato2015-2018/2018/lei/l13709.htm)) | Deployer (volume); **Later** (SQLCipher build) |
| Backups by consistent snapshot (`.backup` or `VACUUM INTO`), never a bare copy while WAL is active; encrypted client-side; key kept apart; restore drills; expiry that propagates erasure | [SQLite backup API](https://www.sqlite.org/backup.html); [VACUUM INTO](https://www.sqlite.org/lang_vacuum.html#vacuuminto); [restic design](https://github.com/restic/restic/blob/master/doc/design.rst) | Deployer |
| Bind the verified client certificate to the account's PSP (an Efí certificate must not write to an Inter account) | A valid certificate for the wrong PSP | **Later** |
| Read-token expiry; audit log of auth failures, token and account changes, webhook rejects and exports | Exfiltration through one leaked read token ([LGPD note, § 12](research/lgpd.md)) | **Later** |
| `raw` opt-in; per-field redaction; default counterparty masking | Minimization (section 2.7) | **Later** |
| Android: token wrapped by a non-exportable Android Keystore AES-GCM key; no Jetpack Security Crypto (all APIs deprecated in favour of the platform Keystore); token file excluded from Auto Backup and device transfer; cleartext off | [Keystore](https://developer.android.com/privacy-and-security/keystore); [Jetpack Security release notes](https://developer.android.com/jetpack/androidx/releases/security); [Auto Backup](https://developer.android.com/identity/data/autobackup); [Network security config](https://developer.android.com/privacy-and-security/security-config) | **Later** (the contract does not cover app storage) |

### 8.2 Risks the contract accepts

- **The webhook secret travels in the URL.** The ingest token is part of `webhook_url`, so it also
  sits in the PSP's webhook configuration and in any proxy access log outside DREX's control. The
  contract treats it as a second factor; the PSP's mutual TLS, verified at the proxy, is the real
  control ([contract](CONTRACT.md);
  [Manual de Padrões, § 3.1, item 9](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf)).
  If it leaks, rotate it with `POST /v1/accounts/{id}/rotate-token` and update the PSP registration.
  Where a PSP offers no mTLS (8.3), the secret is the only cryptographic check.
- **A hostile ingest source can write wrong entries into its own account, and push them again.** A
  malicious or faulty source holding an account's ingest token can create entries with false amounts,
  counterparties or descriptions in that account, within the holder-document and id checks; `merged`
  never overwrites what it wrote first. Third-party data is untrusted input
  ([OWASP API10](https://owasp.org/API-Security/editions/2023/en/0x11-t10)). Removing the entry
  (`DELETE /v1/pix/{e2e_id}?account_id=…`) and re-ingesting the right one only works if the source
  cannot push the bad one again first, so the remedy for a hostile source is rotating the account's
  ingest token or disconnecting the account; purging it removes everything it wrote
  ([contract](CONTRACT.md)).
- **An ingest source learns whether its amount matches.** An ingest token reads nothing, but for an id
  it already knows, the answer `duplicate` versus `conflict` tells it whether the stored amount and
  direction match what it sent. The contract accepts this because the source had to know the id
  ([contract](CONTRACT.md)).
- **Automatic confirmation depends on arrival order.** Links are made as entries arrive and are never
  re-evaluated, so with several candidates the result can differ by order; a tie stays unconfirmed. The
  owner corrects a link with `POST` or `DELETE /v1/unconfirmed/{id}/confirm`. A link writes nothing
  into the history entry, so a wrong link misattributes the Open Finance detail shown beside the entry
  but does not change the history ([contract](CONTRACT.md)).

### 8.3 Webhook authenticity per PSP

The contract's hook endpoint takes the **API Pix** callback body, tolerating unknown fields, and
authenticates by the path secret as a second factor behind the PSP's mTLS at the proxy; it reads no
signature header ([contract](CONTRACT.md)). DREX
registers its URL with the owner's PSP (`PUT /webhook/{chave}`), not with the BCB
([Manual de Padrões v2.10.0, § 6.5.4](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf)).
It needs a publicly trusted server certificate, not an ICP-Brasil participant certificate
([security note, § 2.3](research/security-baseline.md)).

| Source | How the sender authenticates | What the deployer does |
|---|---|---|
| BCB API Pix (any PSP implementing it) | mTLS mandatory; no payload signature in the specification ([Manual de Padrões, § 3.1, item 9](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf); [OpenAPI](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml)) | Verify the PSP's client certificate at the proxy; keep the path secret |
| Efí | mTLS required; Efí first calls without a certificate to check that the server rejects it; TLS 1.2 minimum; optional IP allowlist and a static secret in the URL ([Efí webhooks](https://dev.efipay.com.br/docs/api-pix/webhooks)) | Pin the published chain ([production chain](https://certificados.efipay.com.br/webhooks/certificate-chain-prod.crt)). Its leaf has no Extended Key Usage, so do not hard-require `clientAuth`; pin issuer and name instead ([security note, § 2.3](research/security-baseline.md)) |
| Inter | Callbacks validated with the `ca.crt` downloaded from Internet Banking ("Certificado Webhook"); TLS 1.2 minimum; published callback IP ranges ([Inter webhooks](https://developers.inter.co/docs/webhooks/como-config-webhooks)) | Pin `ca.crt`. Inter's Node sample sets `rejectUnauthorized: false` and checks `req.client.authorized` ([Inter callback](https://developers.inter.co/docs/webhooks/callback-webhook)); prefer rejecting at the handshake |
| Sicoob | The page says notifications use mTLS, and also that extra security is optional: IP allowlist **or** mTLS configured on request by support; it appends `/pix` to the registered URL ([Sicoob API Pix](https://developers.sicoob.com.br/portal/documentacao?slugItem=apis&slugSubItem=pix)) | Ask support for mTLS. With an IP allowlist only, the path secret is the only cryptographic check |
| Asaas | No mTLS; `asaas-access-token` header; official IPs ([Asaas webhooks](https://docs.asaas.com/docs/about-webhooks); [Asaas IPs](https://docs.asaas.com/docs/official-asaas-ips)) | The hook endpoint reads no such header. Verify it at the proxy, or bridge to `POST /v1/ingest/pix` |
| Mercado Pago | No mTLS; `x-signature` HMAC-SHA256 with a timestamp; QR Code notifications cannot be verified this way ([Mercado Pago webhooks](https://www.mercadopago.com.br/developers/en/docs/checkout-api-payments/additional-content/your-integrations/notifications/webhooks)) | As for Asaas; verification is not in the contract |

The security note describes the Asaas and Mercado Pago notifications as those PSPs' own webhooks.
Whether their bodies match the API Pix callback was not established; if they do not, they need a
bridge to the canonical endpoint. IP allowlists and URL secrets are defense in depth, not a substitute
for mTLS or a keyed signature.

### 8.4 Encryption at rest

| Option | Protects | Cost | `sqlite3 drex.db` still works? |
|---|---|---|---|
| LUKS2 / dm-crypt volume | Everything on the volume: database, WAL, temp files, exports, local backups ([cryptsetup FAQ](https://gitlab.com/cryptsetup/cryptsetup/-/wikis/FrequentlyAskedQuestions)) | Free software | Yes |
| fscrypt directory | File contents and names, not sizes, permissions or timestamps ([kernel fscrypt](https://docs.kernel.org/filesystems/fscrypt.html)) | Free software | Yes |
| ZFS native encryption | Dataset contents; `encryption=on` means `aes-256-gcm`; set at creation and unchangeable afterwards ([zfsprops](https://openzfs.github.io/openzfs-docs/man/master/7/zfsprops.7.html)) | Free software | Yes |
| SQLCipher | Database pages, WAL and journals; temp files only if temp storage is in memory ([SQLCipher design](https://www.zetetic.net/sqlcipher/design/)) | Community edition BSD-style with attribution ([licence](https://www.zetetic.net/sqlcipher/license/)); commercial from US$ 999 per application per year ([commercial](https://www.zetetic.net/sqlcipher/commercial/)) | No: the standard CLI cannot open it, which breaks the interface the contract promises |
| SQLite Encryption Extension | Whole database including metadata ([SEE docs](https://www.sqlite.org/see/doc/trunk/www/readme.wiki)) | US$ 2,000 one-time; US$ 3,500 with a year of support ([SEE purchase](https://www.sqlite.org/purchase/see)) | No |

The security note recommends an encrypted volume by default, since it preserves the documented
`sqlite3` interface, with SQLCipher as an optional extra. Never call the database "encrypted" while the
WAL, exports or backups are plaintext. `GET /v1/export` output is plaintext by design.

---

## 9. Not confirmed

### Section 1, perimeter

- No BCB text that names "screen scraping" and forbids it to non-participants; the conclusion is an
  inference ([regulatory perimeter, § 11](research/regulatory-perimeter.md)).
- Whether a deep link or pre-filled instruction that opens the bank's app counts as initiation.
- Amendments after the consolidated texts read: Res. Conjunta 1/2020 v10 and Res. BCB 80/2021
  version 8 (6/11/2025).
- **Disagreement between notes**: the [perimeter note](research/regulatory-perimeter.md) treats
  [Res. CMN 4.893/2021](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20CMN&numero=4893)
  and [Res. BCB 85/2021](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20BCB&numero=85)
  as the cyber-security and cloud rules; the [Open Finance note](research/open-finance-participation.md)
  cites [Res. CMN 4.658/2018](https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Resolu%C3%A7%C3%A3o%20CMN&numero=4658)
  from the RC 1 page and says it did not read that text or verify its date. Neither note states
  whether one replaced the other.
- Banks' internet-banking contract clauses on credential sharing were not audited.

### Section 2, LGPD

- No ANPD position on the household exemption when a natural person uses a hosted service.
- Whether a hosted DREX qualifies as a small agent; the numeric revenue limits of LC 123/2006 and
  LC 182/2021 were not checked.
- Tax, civil, AML and consumer retention periods; no source gives a number for DREX.
- Whether rights, RIPD or art. 20 regulations appeared after the first half of 2026; the content of
  Enunciado CD/ANPD 1/2023; whether the 18/08/2025 rectification of Res. 19/2024 changed a relevant
  clause.
- How the ANPD would judge legitimate interest for counterparties with no contract.
- How bank secrecy applies to counterparties' data.
- Whether the ANPD treats financial data as sensitive in any context; none found.
- A numeric receipt-retention period under the Pix rules: none found
  ([receipt rules, § 9](research/pix-receipt-rules.md)).
- Whether CPF masking is mandatory in statements; the mask rule (middle six digits visible) is
  derived from the manual's examples, not a prose rule; full CNPJ on receipts is inferred from the
  examples.
- **Disagreement between notes**: the [LGPD note](research/lgpd.md) suggests short security-log
  retention (6 to 12 months as an example); the [security note](research/security-baseline.md)
  suggests an audit log of at least 1 year, borrowing the API Pix rule for PSPs
  ([Manual de Padrões, § 3.1, item 7](https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf)).
  Marco Civil sets 6 months for access records (section 5.2). No source fixes a period for DREX's
  audit log.

### Section 3, AI export

- Adequacy decisions other than the EU's in 2026 were not searched exhaustively beyond the
  [ANPD list](https://www.gov.br/anpd/pt-br/acesso-a-informacao/institucional/atos-normativos/regulamentacoes_anpd).
- Status of the AI bill PL 2338/2023 on 2026-12-07 ([LGPD note, § 13](research/lgpd.md)).
- No final ANPD regulation on art. 20; only the consultation and Nota Técnica 12/2025
  ([ANPD news](https://www.gov.br/anpd/pt-br/assuntos/noticias/anpd-apresenta-resultados-da-tomada-de-subsidios-sobre-tratamento-automatizado-de-dados-pessoais)).

### Section 4, Open Finance

- The official standing of the v10 consolidated PDF, which carries an "Interno" watermark; the notes
  cite two renditions of it ([`_P`](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_P.pdf),
  [`_L`](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf)).
- The [Criteria page](https://openfinancebrasil.org.br/criterios-de-participacao/) predates Res.
  Conjunta 21/2026 and still says partnerships need BCB authorization and cannot carry other
  institutions' transaction data. The Open Finance note reads this as lag; counterparties may still
  apply it.
- The BCB schedule for adapting partnerships that existed before Res. Conjunta 21/2026 (art. 52-A).
- Whether a partner entity may be abroad, and what the BCB requires then.
- Whether a pure operator triggers outsourcing or cloud notices by the participant.
- No ANPD guidance specific to Open Finance partnerships.
- Maximum consent duration: the [prior-art note](research/prior-art.md) says consents usually last up
  to 12 months, citing bank pages ([Itaú](https://www.itau.com.br/open-finance)), not a regulation.
- The monthly cost share in reais for a given participant; the note's figures are its own arithmetic.

### Section 5, secrecy, logs, consumer law

- Whether [LC 105/2001](https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp105.htm) reaches payment
  institutions through a CMN act.
- Whether a free hosted service is a consumer relationship, given the remuneration element of
  [CDC, art. 3º, § 2º](https://www.planalto.gov.br/ccivil_03/leis/l8078compilado.htm).

### Section 6, brand

- Whether the manual's naming rules bind a non-participant as regulation, apart from trademark law.
- A manual version newer than 1.6.
- Any BCB publication after 24/12/2025 on the Drex schedule, on switching off the pilot platform or
  on a first delivery without a distributed ledger; on those points only the press reports in 6.2
  were found.
- Whether the BCB has published rules on the use of the Drex name or logo anywhere its site search
  does not reach; none was found.
- Whether the BCB's figurative marks in class 36 (processes 929718666 and 935899766) show the Drex
  logo; their images were not inspected.
- The outcome of the BCB's word mark Drex (935892850) and of the "DEX" appeal it waits on.
- Whether a Drex mark is held for the BCB under another holder record; the holder search used the
  BCB's CNPJ, and the word searches find only marks with a word element.
- Whether "Drex" counts as a name typical of SFN/SPB institutions under
  [Res. Conjunta 1/2020, art. 36, § 5º, IV](https://normativos.bcb.gov.br/Lists/Normativos/Attachments/51028/Res_Conj_0001_v10_L.pdf).
- How the INPI or a court would weigh confusion between DREX, as software, and the BCB's marks; no
  decision on a software product was found, and none was searched for beyond the INPI records in 6.2.

### Section 7, Android

- The MIME type each bank app emits when sharing a receipt; Nubank's image sharing is from user
  reports ([Android note, § 8](research/android-capture.md)).
- Whether Play Console demands a declaration for a notification listener; the
  [declaration article](https://support.google.com/googleplay/android-developer/answer/9214102) does
  not name one.
- Whether Android 13+ restricted settings also cover notification access; the
  [Android Help page](https://support.google.com/android/answer/12623953) gives accessibility as its
  only example.
- Whether Android 15+ classifies bank Pix notifications as sensitive beyond OTP detection
  ([Android 15 changes](https://developer.android.com/about/versions/15/behavior-changes-all#otp-redaction)).
- Whether Play Protect blocks ADB installs; the
  [guidance](https://developers.google.com/android/play-protect/warning-dev-guidance) addresses
  internet sources only.
- How review would treat a Pix-history notification listener.
- The right Financial features category.

### Section 8, security

- The "Documento Interno" label on the BCB security manual v6.01.
- Sicoob: the page contradicts itself on mandatory mTLS, and its webhook CA is not published.
- Inter's client-certificate subject and CA, and whether a no-mTLS mode exists.
- The algorithm of Efí's "HMAC na URL"; treat it as a static URL secret.
- Any BCB-defined signature on the webhook body; none in API Pix 2.10.0 or 2.11.0-rc1.
- SEE's handling of WAL, journal and temp files; current SQLCipher pricing; Litestream encryption;
  OEM behaviour of `allowBackup="false"`.
- **Disagreement between notes and the contract on the callback**: the
  [security note](research/security-baseline.md) lists a `pagador` field in the callback; the
  [prior-art note](research/prior-art.md) says the BCB schema has only free-text `infoPagador`. The
  contract follows the latter: the callback carries no payer identity.
- **Disagreement on the id pattern**: the security note validates the 8-character agent segment as
  digits; the contract allows `[0-9A-Z]` because a Pix initiated through Open Finance uses the
  initiator's CNPJ prefix, which may contain letters; the prior-art note reports that the BCB schema
  requires only 32 alphanumeric characters
  ([API Pix OpenAPI](https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml)).
- **Disagreement on the path secret**: the LGPD note recommends replacing the token in
  `/v1/hooks/{ingest_token}` with a header or a short-lived signed URL; the security note accepts a
  path capability behind mTLS with log redaction. The contract sides with the security note: it keeps
  the path token as a second factor behind mTLS, writes no request log itself, and states that the
  token also lives in the PSP's configuration and in proxy logs (section 8.2).
