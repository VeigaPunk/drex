# Pix participants directory — provenance, method, and cross-check

Snapshot date: **2026-12-07** (BCB publication date `07/12/2026`).
Machine-readable output: **`participants.json`** — 837 active Pix participants, one object per
8-digit ISPB, sorted by `ispb`, UTF-8, no duplicate ISPB.

The canonical source is the Banco Central do Brasil (BCB) publication **“Lista de participantes
ativos do Pix”**, downloaded as the dated CSV linked from the BCB Pix participants page. The STR
list is used only as a cross-check; it is **not** used to filter or extend the Pix directory.

## Sources and publication dates

| Role | URL | Date observed | Notes |
|---|---|---|---|
| BCB Pix participants landing page | `https://www.bcb.gov.br/estabilidadefinanceira/pix-participantes` | accessed 2026-12-07 | Angular page; the participant list is rendered by the `bcb-documentos` component with identifier `participantes_pix_pdf`. |
| Page content API | `https://www.bcb.gov.br/api/paginasite/sitebcb/estabilidadefinanceira/pix-participantes` | accessed 2026-12-07 | Returns the page HTML fragment; confirms the `participantes_pix_pdf` component. |
| Documents API | `https://www.bcb.gov.br/api/servico/sitebcb/documentosdados?tronco=estabilidadefinanceira&guidLista=0d38685e-4312-4182-8235-57e679c6a61a&ordem=Ordem&pasta=&quantidade=1000` | `DataPublicacao` **2026-12-07T21:00:25Z** | Returns one document: title `Participantes do Pix`, file `lista-participantes-instituicoes-em-adesao-pix-20261207.pdf`. |
| Pix PDF (human-readable) | `https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix_pdf/lista-participantes-instituicoes-em-adesao-pix-20261207.pdf` | **2026-12-07** (“Publicado em: 07/12/2026”) | 33 pages; contains both “Lista de participantes ativos do Pix” and “Lista de instituições em processo de adesão ao Pix”. |
| Pix CSV (machine-readable, used) | `https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix/lista-participantes-instituicoes-em-adesao-pix-20261207.csv` | HTTP `Last-Modified` **2026-12-07T21:00:18Z**; publication date 2026-12-07 | 124,321 bytes; Windows-1252 (`cp1252`), semicolon-delimited; contains the same two tables as the PDF. No date row inside the CSV. |
| STR open-data dataset | `https://dadosabertos.bcb.gov.br/dataset/lista-de-participantes-do-str` | dataset `metadata_modified` 2026-01-20T15:35:54Z | Dataset metadata is older than the file; the file itself is updated independently. |
| STR dataset API | `https://dadosabertos.bcb.gov.br/api/3/action/package_show?id=lista-de-participantes-do-str` | accessed 2026-12-07 | Lists the CSV/PDF resources. |
| STR CSV (current, Portuguese, used for cross-check) | `https://www.bcb.gov.br/content/estabilidadefinanceira/str1/ParticipantesSTR.csv` | HTTP `Last-Modified` **2026-12-07T09:00:55Z** | 46,778 bytes; 473 data rows; UTF-8 BOM; no publication date inside. |
| STR CSV (English variant, rejected) | `https://www.bcb.gov.br/pom/spb/ing/ParticipantesSTRIng.csv` | HTTP `Last-Modified` **2023-04-24T13:34:20Z** | 357 data rows; stale. Not used. See “Cross-check” below. |

Local raw copies (all under `research/raw/`):

| File | Bytes | SHA-256 |
|---|---:|---|
| `pix-participantes-20261207.csv` | 124,321 | `c5ae73bbdc60460d52d9b883d2c98211eb206e6a9dfa06b4d313c753dad1215e` |
| `pix-20261207.pdf` | 158,010 | `219413f8032098bb6469747301cd064d8c422759026990121439414fb1fb24c3` |
| `pix-20261207.txt` (pdftotext -layout) | 380,527 | `ad76ab3d5865f894d1e142e84e1eb0e87a915e98256b1565a625c54660828509` |
| `str-participantes-pt.csv` | 46,778 | `2a10f39fb136e8b8997e4c169437eb8c6a839bc8b105c3ba7b24dbbfcaa6d2cf` |
| `documentos.json` | 390 | `199d541540eae8675b3e8e291b579dd4cee76406a9688fcfc70f360d15ee4f46` |
| `page-api.json` | 16,981 | `3d59ca0192676f7ebfd22f0203337f31ac0a1f7c0d2dbaa65a6ad469ff32b8a8` |
| `od-str.json` | 4,694 | `e527d8982ce5f8b4cd65d3028c87b6fba1d043961f7f412aa70e3482a35da4a4` |

## Row counts

| Stage | Count | Notes |
|---|---:|---|
| CSV records in the file | 876 | 1 title + 1 header + **854 active rows** + 1 blank + 1 section title + 1 header + **17 adhesion rows**. |
| Active table (“Lista de participantes ativos do Pix”) | **854** | All 854 records have 11 columns. |
| Active rows with a valid 8-digit ISPB | **837** | Written to `participants.json`. |
| Active rows without an ISPB | **17** | Excluded; names listed below. |
| Adhesion table (“Lista de instituições em processo de adesão ao Pix”) | **17** | Excluded — not the active list, even where the status is “Ativo em operação restrita”. |
| Adhesion rows with an ISPB | 15 | Not written. |
| Adhesion rows without an ISPB | 2 | `NAIP IP S.A.`, `PROFITTO SCMEPP LTDA`. |
| Output objects in `participants.json` | **837** | Sorted by `ispb`; 0 duplicate ISPB. |
| Objects with `short_name` | **274** | 32.7% of 837. |
| Objects with `short_name: null` | **563** | 67.3% of 837. |
| Distinct `short_name` values | **39** | All 39 requested brands are represented; see below. |
| STR data rows | 473 | Cross-check only. |
| ISPB intersection (Pix ∩ STR) | **240** | All 240 names match after normalization. |
| Pix-only ISPB | 597 | Mostly indirect SPI/Pix participants and cooperatives. |
| STR-only ISPB | 233 | Non-Pix STR participants. |

### Filtering rule for “active”

1. Read only the **first table**, whose title is exactly
   `Lista de participantes ativos do Pix` (PDF/CSV), ending at the blank line before
   `Lista de instituições em processo de adesão ao Pix`.
2. Keep a row only if its `ISPB` column is a non-empty string matching `^[0-9]{8}$`.
3. Do **not** filter on `Tipo de Instituição`, `Autorizada pelo BCB`,
   `Tipo de Participação no SPI`, `Tipo de Participação no Pix`,
   `Modalidade de Participação no Pix`, `Iniciação de Transação de Pagamento`,
   `Facilitador de serviço de Saque e Troco (FSS)`, or CNPJ.
4. Do **not** infer or zero-pad an ISPB from a shorter value, a CNPJ, or memory. The 17 active
   rows with an empty ISPB are excluded because the acceptance requires an 8-digit ISPB that
   comes from the downloaded file.
5. The second table is **not** part of the active directory. Its “Ativo em operação restrita”
   status is a stage of the adhesion process, not the BCB active-participant table.

### Active rows excluded for missing ISPB (17)

`ACCESSTAGE IP LTDA.`, `B3 IP LTDA`, `BELVO IP`, `CREDSYSTEM IP`, `CUMBUCA IP LTDA.`,
`DELEND IP LTDA.`, `FINNET S/A IP`, `INFINIA BRASIL IP LTDA.`, `INICIADOR IP LTDA`, `KLAVI IP`,
`LEND IP LTDA.`, `LINA INSTITUICAO DE PAGAMENTO S.A`, `MUEVY IP S.A.`,
`OMIE INSTITUICAO DE PAGAMENTO LTDA.`, `PLUGGY BRASIL IP LTDA.`, `TBANKS IP S.A.`,
`VISA CONECTA IP LTDA.`

These are active rows in the BCB table but have no published ISPB. They cannot be keyed by ISPB;
no identifier was invented.

### Adhesion table excluded from the active directory (17)

| # | Name | ISPB | Status |
|---:|---|---|---|
| 1 | AWX BRASIL IP LTDA. | 52076716 | Etapa Homologatória |
| 2 | BRAZA BANK S.A. BCO DE CÂMBIO | 19307785 | Etapa Homologatória |
| 3 | CHECKOUT DO BRASIL IP LTDA | 35379930 | Etapa Homologatória |
| 4 | CREDIMÓVEL SCD S.A. | 45341994 | Ativo em operação restrita |
| 5 | EXTRATTA IP | 36000836 | Ativo em operação restrita |
| 6 | FLASH IP LTDA. | 32223020 | Etapa Homologatória |
| 7 | GETNET IP | 10440482 | Ativo em operação restrita |
| 8 | GO SCD S.A. | 61637240 | Aguardando Início da Etapa de Operação Restrita |
| 9 | LEND SCD S.A. | 37526080 | Aguardando Início da Etapa de Operação Restrita |
| 10 | NAIP IP S.A. | (none) | Etapa Homologatória |
| 11 | PROFITTO SCMEPP LTDA | (none) | Etapa Homologatória |
| 12 | QYON IP LTDA. | 42547503 | Ativo em operação restrita |
| 13 | SAFETYPAY BRASIL IP LTDA | 12102128 | Etapa Homologatória |
| 14 | SEM PARAR IP | 04088208 | Etapa Homologatória |
| 15 | SOLVER IP | 47377613 | Etapa Homologatória |
| 16 | SWILE IP LTDA. | 37374538 | Etapa Homologatória |
| 17 | WNT CAPITAL DTVM | 45854066 | Etapa Homologatória |

## `short_name` mapping

`name` is the **`Nome Reduzido`** exactly as published by the BCB (whitespace collapsed only).
`short_name` is the everyday brand, filled only when a deterministic rule matched the official
name. No fuzzy matching, no name translation, and no ISPB lookup from memory.

All **39 requested brands** are represented, covering **274 rows**:

| Brand | Rows | Rule / note |
|---|---:|---|
| Sicoob | 140 | `BANCO SICOOB S.A.` plus 139 cooperatives whose official name contains `SICOOB`. |
| Sicredi | 96 | `BANCO COOPERATIVO SICREDI` plus 95 cooperatives whose official name contains `SICREDI`. |
| PicPay | 2 | `PICPAY` (22896431) and `PICPAY BANK - BANCO MÚLTIPLO S.A` (09516419). |
| Other 36 brands | 1 each | See the disambiguation notes below. |

The 36 single-row brands are: `Nubank`, `Itaú`, `Bradesco`, `Banco do Brasil`, `Caixa`,
`Santander`, `Inter`, `C6 Bank`, `Mercado Pago`, `PagBank`, `BTG Pactual`, `Safra`, `Original`,
`Neon`, `Stone`, `Efí`, `Asaas`, `Cora`, `Will Bank`, `Banrisul`, `BRB`, `Banco Pan`, `Daycoval`,
`XP`, `Agibank`, `BMG`, `Digio`, `RecargaPay`, `99Pay`, `InfinitePay`, `Banco do Nordeste`,
`Banestes`, `Mercantil`, `BV`, `Sofisa`, `ABC Brasil`.

### Disambiguations and non-obvious aliases

- **Sicoob / Sicredi**: the official names of the central bank and the affiliated cooperatives
  carry the brand. Mapping every such row to the brand is deliberate; the rows remain distinct by
  ISPB.
- **PicPay**: both the IP and the bank arm are PicPay group entities. They are distinct ISPBs
  (`22896431`, `09516419`) and both are in the active table.
- **C6 Bank**: only `BCO C6 S.A.` (`31872495`) is mapped. `C6 CTVM LTDA.` (`32345784`) is a
  brokerage and is left `null`.
- **Itaú**: only `ITAÚ UNIBANCO S.A.` (`60701190`) is mapped. `CCLA DE ITAÚNA E REGIÃO LTDA`
  (`66463407`) is a different cooperative (“Itaúna”), not Itaú, and is left `null`.
- **Original**: `BANCO ORIGINAL` (`92894922`) is mapped. `CC ORIGINAL - SICOOB ORIGINAL`
  (`81292278`) is a Sicoob cooperative and is mapped to `Sicoob`, not `Original`.
- **Will Bank**: the only match is
  `WILL FINANCEIRA S.A.CFI - EM LIQUIDAÇÃO EXTRAJUDICIAL` (`23862762`). The official site
  (`https://www.willbank.com.br/`) confirms the extrajudicial liquidation (`21.01.2026`). The
  entity is still in the active BCB table, so it is kept; the liquidation status is part of the
  official name.
- **Banrisul**: the bank is `BCO DO ESTADO DO RS S.A.` (`92702067`); its reduced name does not
  contain the brand, which is why a name search first missed it. `BANRISUL PAGAMENTOS IP`
  (`92934215`) is the payments arm and carries `Banrisul Pagamentos`. Corrected on 2026-12-08;
  the earlier mapping put the brand on the payments arm.
- **BV**: two entities. `BCO BV S.A.` (`01858774`) signs the personal account contracts and
  `BCO VOTORANTIM S.A.` (`59588111`) is the Open Finance participant; both carry `BV`.
- **Cielo**: `CIELO IP S.A.` (`01027058`) carries `Cielo`.
- **InfinitePay**: `CLOUDWALK IP S.A.` (`18189547`) is the legal entity. InfinitePay’s terms
  (`https://www.infinitepay.com.br/termos`) identify
  `CLOUDWALK INSTITUIÇÃO DE PAGAMENTO E SERVIÇOS LTDA.`, CNPJ `18.189.547/0001-42`; the brand is
  `InfinitePay` (CloudWalk’s consumer brand).
- **Cora**: `CORA SCFI` (`37880206`). `https://www.cora.com.br/` gives the legal name
  `Cora Sociedade de Crédito, Financiamento e Investimento S.A.`, CNPJ `37.880.206/0001-63`.
- **Efí**: `EFÍ S.A. - IP` (`09089356`). The official name already carries the brand.
- **Neon**: `NEON PAGAMENTOS S.A. IP` (`20855875`). The official name already carries the brand.

**Brands not matched:** none of the 39 requested brands. Other recognizable brands in the file
were deliberately left `null` because they were not in the requested list — for example
`Unicred`, `Cresol`, `MagaluPay`, `FitBank`/`FITS IP`, `Binance`, `Ouribank`, `Travelex`,
`Ebury`, `SumUp`, and `QI`. This is a scope decision, not a matching failure.

`short_name` is **not unique**: Sicoob (140 rows), Sicredi (96 rows), and PicPay (2 rows) share a
brand across multiple ISPBs. Key by `ispb`, never by `short_name`.

## Cross-check against the STR/ISPB list

Current Portuguese STR file (`ParticipantesSTR.csv`, 2026-12-07):

- **473** data rows; all 473 have an 8-digit ISPB; **0** duplicate ISPBs.
- **240** ISPBs overlap with the Pix active list.
- **240/240** overlapping names are identical after accent/case/punctuation normalization. No
  ISPB maps to a clearly different institution.
- **597** Pix participants are not in STR (mostly indirect SPI/Pix participants).
- **233** STR participants are not in the Pix list (non-Pix STR institutions such as Selic,
  Bacen, and various DTVMs/CFIs).
- Of the 837 Pix rows, **212** declare `Tipo de Participação no SPI = Direta` and **625**
  declare `Indireta`. Of the 212 “Direta” rows, **210** are in STR; the two exceptions are:
  - `ADYEN DO BRASIL IP LTDA.` — ISPB `14796606`
  - `QUERO-QUERO VERDECARD IP S.A.` — ISPB `01722480`
  
  Both are in the active Pix table with `Direta` in the SPI column but absent from the current
  STR file. The two files are not synchronized (Pix CSV `Last-Modified` 2026-12-07T21:00:18Z;
  STR CSV 2026-12-07T09:00:55Z). The Pix list remains authoritative for Pix; STR is not used to
  filter the output.
- **30** Pix rows with `Tipo de Participação no SPI = Indireta` are nevertheless in STR. This is
  not a contradiction: STR participation and Pix/SPI participation are different dimensions; an
  institution can be a direct STR participant while participating in Pix indirectly.

**Rejected English STR variant:** `ParticipantesSTRIng.csv` has HTTP `Last-Modified`
2023-04-24T13:34:20Z and 357 data rows. It is stale and was **not** used. Using it would have
produced 29 false name differences among the 240 overlapping ISPBs (for example
`CORA SCD S.A.` vs the current `CORA SCFI`, `HUB IP S.A.` vs `MAGALUPAY`, and `FITBANK IP` vs
`FITS IP`). The current Portuguese file matches all 240.

## What could not be confirmed from a primary source

- **ISPB for the 17 active rows without one.** Neither the Pix CSV nor the current STR CSV
  publishes an ISPB for these rows. No ISPB was inferred; they are excluded from the JSON. Their
  CNPJs are present in the CSV, but a CNPJ is not an ISPB. Two name-similar STR entries exist —
  `CREDSYSTEM SCD S.A.` (39664698) and `LEND SCD S.A.` (37526080) — but those are different
  legal entities (SCD, not the `... IP` row in the Pix table), so their ISPBs were not borrowed.
- **Why `ADYEN DO BRASIL IP LTDA.` (14796606) and `QUERO-QUERO VERDECARD IP S.A.` (01722480) are
  absent from the current STR file** even though the Pix CSV marks them as
  `Tipo de Participação no SPI = Direta`. The discrepancy is observed; its cause (update timing,
  different participation semantics, or an STR-list omission) was not confirmed.
- **Whether the 17 “em processo de adesão” rows, including the four “Ativo em operação restrita”
  rows, should ever be treated as active.** The BCB places them in a separate table titled
  `Lista de instituições em processo de adesão ao Pix`; the decision to exclude them is based on
  that table title, not on a BCB statement that they are non-active.
- **The exact publication timestamp of the PDF.** The PDF text and the documents API agree on the
  civil date `07/12/2026`, and the API gives `DataPublicacao` `2026-12-07T21:00:25Z`. An HTTP body
  GET of the PDF returned `Last-Modified` `2026-12-07T09:01:01Z`, and an earlier HEAD returned a
  different `Content-Length` (158,063 vs 158,010). The CSV’s `Last-Modified`
  (`2026-12-07T21:00:18Z`) is consistent with the API. The CSV is the data source; the PDF
  timestamp variance does not affect the ISPB data.
- **Brand aliases not independently verified on an institution page.** `BV` for
  `BCO VOTORANTIM S.A.` (bv.com.br returned HTTP 403), `Banrisul` for
  `BANRISUL PAGAMENTOS IP`, and `PicPay` for `PICPAY BANK - BANCO MÚLTIPLO S.A` are name-based
  matches. `Cora`, `InfinitePay`/`CloudWalk`, and `Will Bank` were checked against the
  institutions’ own pages (URLs in the disambiguation notes). The Sicoob/Sicredi cooperative
  mappings are based on the brand appearing in the official name, not on a per-cooperative site
  check.
- **Names for the 597 Pix-only rows** could not be cross-checked against STR because those rows
  are not in STR. They come from the Pix CSV as published.

## Validation

Run against `participants.json`:

- `jq empty participants.json` — parses.
- `jq 'length' participants.json` — **837**.
- Every `ispb` matches `^[0-9]{8}$` — **837/837**.
- Every object has exactly the keys `ispb`, `name`, `short_name` — **837/837**.
- Every `name` is a non-empty string; every `short_name` is a non-empty string or `null`.
- Duplicate `ispb` count — **0**.
- Array is sorted by `ispb` — yes.
- Encoding — UTF-8; accents preserved (e.g., `ITAÚ`, `EFÍ`, `MÚLTIPLO`, `LIQUIDAÇÃO`).

## Implications for pixhist

1. **Use `ispb` as the canonical key, always a string.** Leading zeros are significant
   (`00000000` Banco do Brasil, `00000208` BRB). Never store it as an integer and never
   zero-pad a value that did not come from the source.
2. **Keep `name` and `short_name` separate.** `name` is the official BCB `Nome Reduzido`;
   `short_name` is a nullable presentation layer. `short_name` is not unique (Sicoob, Sicredi,
   PicPay), so grouping or account matching must key on `ispb`.
3. **Ship a pinned snapshot, not a live lookup.** The BCB URL is date-stamped and older files
   are removed (our 2026-12-03 probe already returned 404 on 2026-12-07). Store the snapshot
   date, source URL, and SHA-256 in the database/seed metadata so a later refresh is auditable.
4. **Refresh by resolving the latest document, not by guessing a date.** The page’s
   `documentosdados` API returns the current `Url` and `DataPublicacao`. If a refresh job is
   added, parse the two-table CSV structure and re-apply the same active filter; do not assume
   the file has only one table.
5. **Exclude the “em processo de adesão” table from the active bank picker.** The 17 rows
   include “Ativo em operação restrita” but are still in the adhesion process. If the product
   wants to show pending institutions, keep them in a separate list and label them as such.
6. **The 17 active rows without ISPB need a product decision.** They cannot be represented in
   this directory’s schema without inventing an identifier. Omit them from ISPB-keyed account
   creation, or model them separately; do not fall back to a CNPJ-derived pseudo-ISPB.
7. **Do not filter the Pix directory by STR membership.** 597 of the 837 Pix participants are
   not in STR, and 233 STR participants are not Pix participants. A strict intersection would
   also drop two “Direta” Pix participants (Adyen and Quero-Quero Verdecard) that are absent
   from the current STR file.
8. **Do not infer operational health from the official name.** Names can be truncated
   (`WORK 8 INSTITUIÇÃO DE PAGAMENT`), can carry a liquidation status
   (`WILL FINANCEIRA S.A.CFI - EM LIQUIDAÇÃO EXTRAJUDICIAL`), or can be a payments arm rather
   than a bank (`BANRISUL PAGAMENTOS IP`). Display the published name; keep status/health out of
   this table.
9. **Expect `short_name: null`.** 563 of 837 rows have no brand mapping. The Android app and any
   export must render the official `name` when `short_name` is null, and must not treat a null as
   an error or an unknown bank.
10. **Convert encoding at build time.** The BCB CSV is Windows-1252 and semicolon-delimited; the
    JSON is UTF-8. Do not parse the raw CSV at runtime with a comma-delimited/UTF-8 assumption.
11. **Keep the brand mapping as data, not code.** It is a curated presentation layer that will
    change when brands rebrand or new well-known institutions appear. A future update should be
    able to replace `short_name` values without touching the canonical `ispb`/`name` rows.
12. **For Open Finance and logos, join on ISPB.** The directory covers every active Pix
    participant that has a published ISPB (837). Use `name` for the canonical label and
    `short_name` only as optional display sugar.
