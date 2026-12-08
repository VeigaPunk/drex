# Pix institution ranking from Banco Central data — 2026-11-30

Reconnaissance for the DREX bank-compatibility work. This file answers one question: **which
institutions actually matter for Pix, measured by the best per-institution series the Banco
Central publishes, and which of them are missing from the 26-brand research list?**

Machine-readable companion: `_ranking.json`. Raw response, per-ISPB table and build script:
`raw/chavespix_2026-11-30.json`, `raw/chavespix_ispb_2026-11-30.csv`,
`raw/chavespix_brand_2026-11-30.csv`, `build_ranking.py`.

## 0. Five-line answer

1. The only official per-institution Pix statistic is the **stock of active Pix keys in the DICT**;
   on **2026-11-30** it totals **1,034,896,918 keys** across **844 ISPB** (607 commercial brands).
2. Leaders: **Nubank 18.2737%**, **Caixa 12.8698%**,
   **PicPay 10.0230%**, **Mercado Pago 8.1239%**,
   **Inter 5.9946%**; the top ten already hold
   **77.70%** of all keys.
3. **28 brands** are needed to reach **95.02%** of the key stock.
4. **18** of those 28 are already in the research list. **10 are missing**:
   99Pay (#13), Banco Pan (#15), RecargaPay (#18), Will Bank (#19), Binance (#23), NG Cash (#24),
   Maree (#25), Dock (#26), BV (#27), Wise (#28) — together **7.2879%** of all keys,
   more than Itaú's 5.15%.
5. The Banco Central publishes **no per-institution transaction count/value and no per-institution
   account count**; its transaction statistics are by segment only. For companies (PJ), Cielo
   (#16 PJ, 1.83%), dLocal (#19 PJ), Woovi, iFood Pago, Iugu and Celcoin are additional gaps.

## 1. What the Banco Central actually publishes

Landing page: **Pix em números** — <https://www.bcb.gov.br/estabilidadefinanceira/pix-em-numeros-estatisticas>
(the old `estatisticaspix` URL now returns a `bcb-redirect` to this page). The page is Angular;
its content is available at
<https://www.bcb.gov.br/api/paginasite/sitebcb/estabilidadefinanceira/pix-em-numeros-estatisticas>
and lists the official charts: transactions, values, keys by type/nature, DICT users, DICT accounts,
and participant counts. Its notes define key data as *“estoque do último dia do mês das chaves
cadastradas no DICT”* — i.e. a month-end stock, not a flow.

Open data: dataset **“Estatísticas do Pix”**,
<https://dadosabertos.bcb.gov.br/dataset/pix> (11 resources, CKAN
`metadata_modified` 2026-10-29), served by the Olinda OData service
<https://olinda.bcb.gov.br/olinda/servico/Pix_DadosAbertos/versao/v1/odata/>.

| OData resource | Granularity | Per-institution? |
|---|---|---|
| `ChavesPix(Data='YYYY-MM-DD')` — *Estoque de Chaves Pix por Participante* | month-end stock, per **ISPB**, split **PF/PJ**, split by key type | **yes** |
| `PixUsuariosCadastradosDICT` | national monthly totals, PF/PJ | no |
| `EstatisticasTransacoesPix(Database='YYYYMM')` | month, payer/receiver PF/PJ, region, age, initiation form, nature, purpose | no |
| `TransacoesPixPorMunicipio(DataBase='YYYYMM')` | month × municipality, PF/PJ payer/receiver | no |
| `CnaePorteRecebedor(Database='YYYYMM')` | month × receiver CNAE/size/MEI | no |
| `EstatisticasFraudesPix(Database='YYYYMM')` | month, MED fraud aggregates | no |

The `ChavesPix` documentation is explicit: it returns `Data`, `ISPB`, `Nome`, `NaturezaUsuario`
(`PF`/`PJ`), `TipoChave` (`CPF`, `CNPJ`, `Celular`, `e-mail`, `Aleatória`), `qtdChaves` and
`Segmento`; the `Data` parameter is an **initial** date and the API returns every month from it
onward (this is why `ChavesPix(Data='2025-12-31')` returns 13 months, while
`ChavesPix(Data='2026-11-30')` returns exactly the latest month).
Spec: <https://olinda.bcb.gov.br/olinda/servico/Pix_DadosAbertos/versao/v1/documentacao>.

The participant directory — **“Lista de participantes ativos do Pix”**, 2026-12-07
(<https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix_pdf/lista-participantes-instituicoes-em-adesao-pix-20261207.pdf>,
machine-readable CSV alongside it) — contains name, ISPB, CNPJ, institution type, SPI/Pix
participation type, modality, initiation and FSS flags. **It contains no key or account counts**;
the counts come from the separate `ChavesPix` resource, joined by ISPB. The repo snapshot of the
directory is `server/data/participants.json` (837 active ISPB; provenance in
`docs/research/participants.md`).

### What is not published

- **No per-institution transaction count or value.** The transaction resources above have no ISPB
  dimension. The BCB's own report publishes transaction participation only by **institution
  segment** (see §8), plus an HHI concentration index.
- **No per-institution account count.** The page has a `PixContasDICT` chart, but it is a national
  aggregate; neither the OData service nor the CKAN dataset exposes accounts per participant.
- No per-institution fraud/MED breakdown (only national MED aggregates).

This absence is the finding, not a gap to fill from memory: any “market share” number for a named
bank that is not key stock is an estimate from a third party, not Banco Central data.

## 2. Measure and method

**Measure:** `qtdChaves` summed over all five key types, per ISPB and `NaturezaUsuario`, from
`ChavesPix(Data='2026-11-30')`; then summed per commercial brand. This is the *stock of active
keys registered in the DICT*, i.e. keys owned by accounts at that institution on the reference
date. It is a reach/coverage measure, not a transaction-volume measure.

**Reference date:** 2026-11-30. It is the latest month available: the same query for 2026-12-31
returns an empty `value` array (saved as `raw/chaves_2026-12-31.json`). The series is monthly and
backward-compatible: the 2025-12-31 query also returns 2026-01..11, and the 2025-12-31 month sums
to 920,073,328 keys (used only as a trend cross-check).

**Brand aggregation.** BCB publishes per ISPB, and some brands are many ISPB. The mapping uses
`participants.json` `short_name` first, with explicit overrides where it is null or splits a brand:

| Brand | ISPB aggregated | Why |
|---|---|---|
| Sicoob | 136 | each cooperative is a separate Pix participant |
| Sicredi | 99 | same |
| PicPay | 2 | `PICPAY` + `PICPAY BANK` |
| Itaú | 2 | `ITAÚ UNIBANCO` + `BCO ITAUCARD` (the latter has 1 key) |
| BV | 2 | `BCO BV` + `BCO VOTORANTIM` (same group) |
| Banrisul | 2 | `BCO DO ESTADO DO RS` + `BANRISUL PAGAMENTOS` |

All other brands are a single ISPB. The full 844-row mapping is in
`raw/chavespix_ispb_2026-11-30.csv`; the 607-brand ranking is
`raw/chavespix_brand_2026-11-30.csv`.

**Top 15 ISPB as BCB publishes them (before brand aggregation):**

| # | ISPB | Nome (BCB) | Segmento | Keys | Share |
|---|---|---|---|---|---|
| 1 | 18236120 | NU PAGAMENTOS - IP | Instituição de Pagamento | 189,113,658 | 18.2737% |
| 2 | 00360305 | CAIXA ECONOMICA FEDERAL | Caixa Econômica Federal | 133,188,741 | 12.8698% |
| 3 | 22896431 | PICPAY | Instituição de Pagamento | 103,727,646 | 10.0230% |
| 4 | 10573521 | MERCADO PAGO IP LTDA. | Instituição de Pagamento | 84,073,882 | 8.1239% |
| 5 | 00416968 | BANCO INTER | Banco Múltiplo | 62,037,979 | 5.9946% |
| 6 | 60746948 | BCO BRADESCO S.A. | Banco Múltiplo | 58,419,075 | 5.6449% |
| 7 | 60701190 | ITAÚ UNIBANCO S.A. | Banco Múltiplo | 53,250,297 | 5.1455% |
| 8 | 90400888 | BCO SANTANDER (BRASIL) S.A. | Banco Múltiplo | 42,495,545 | 4.1063% |
| 9 | 08561701 | PAGSEGURO INTERNET IP S.A. | Instituição de Pagamento | 40,001,507 | 3.8653% |
| 10 | 00000000 | BCO DO BRASIL S.A. | Banco Múltiplo | 37,852,294 | 3.6576% |
| 11 | 31872495 | BCO C6 S.A. | Banco Múltiplo | 28,203,622 | 2.7253% |
| 12 | 20855875 | NEON PAGAMENTOS S.A. IP | Instituição de Pagamento | 23,774,862 | 2.2973% |
| 13 | 24313102 | 99PAY IP S.A. | Instituição de Pagamento | 22,703,653 | 2.1938% |
| 14 | 18189547 | CLOUDWALK IP S.A. | Instituição de Pagamento | 15,395,958 | 1.4877% |
| 15 | 59285411 | BANCO PAN | Banco Múltiplo | 12,789,188 | 1.2358% |

Sicoob and Sicredi do not appear in this table as systems: the largest single Sicoob ISPB holds
805,096 keys and the largest Sicredi ISPB holds 578,328, which is why aggregating cooperatives
changes the picture.

**Why key stock is the right proxy.** At segment level it tracks the BCB's own transaction-count
shares: institutions of payment hold **51.09%** of keys versus **50%** of 2025 payer-side
transactions; banks are the second group in both. It is not a value-share proxy: BCB reports 61.3%
of transaction value for banks múltiplos and 21.3% for IPs in 2025, a very different split from the
key stock. Per-institution validation is impossible because BCB does not publish that series.

**Integrity checks.** The response has 5,901 rows, no `@odata.nextLink`, all rows dated
2026-11-30, and sums to 1,034,896,918. The 844 ISPB are consistent with the active list: 808 of them
are in the 837-name directory, 36 have key stock but are absent from the directory (59,974 keys,
0.006%), and 29 directory entries have zero keys in this month. SHA-256 of the saved response:
`c6a43d8d7b1fcfcb5fc8d34c5e20a30d5c3b5fe2ae6896b033ba797ff157f610`.

## 3. Market totals on 2026-11-30

| Item | Value |
|---|---:|
| Active Pix keys, all types | **1,034,896,918** |
| Individuals (PF) | 981,898,658 (94.88%) |
| Companies (PJ) | 52,998,260 (5.12%) |
| ISPB with at least one key | 844 |
| Commercial brands (aggregated) | 607 |
| DICT registered users (same date, national) | 188,362,832 (169,317,331 PF + 19,045,501 PJ) |
| Implied keys per registered user | 5.49 |

**Key stock by key type:**

| Key type | Keys | Share |
|---|---|---|
| Aleatória | 547,878,665 | 52.94% |
| Celular | 168,062,210 | 16.24% |
| CPF | 155,096,958 | 14.99% |
| e-mail | 147,204,681 | 14.22% |
| CNPJ | 16,654,404 | 1.61% |

Both breakdowns are sums of the same `ChavesPix` response, by `TipoChave` and `Segmento`; the raw
file is `raw/chavespix_2026-11-30.json`. DICT user counts come from `PixUsuariosCadastradosDICT`
(same OData service), saved as `raw/pix_usuarios_dict.json`.

**Key stock by BCB institution segment:**

| BCB segment | Keys | Share |
|---|---|---|
| Instituição de Pagamento | 528,681,503 | 51.09% |
| Banco Múltiplo | 325,015,489 | 31.41% |
| Caixa Econômica Federal | 133,188,741 | 12.87% |
| Cooperativa de Crédito | 23,535,633 | 2.27% |
| Sociedade de Crédito, Financiamento e Investimento | 12,739,499 | 1.23% |
| Banco Comercial | 4,421,286 | 0.43% |
| Sociedade Corretora de TVM | 4,338,478 | 0.42% |
| Sociedade de Crédito Direto | 1,886,891 | 0.18% |
| Banco Múltiplo Cooperativo | 805,580 | 0.08% |
| Other (SEP, APE, SCM, IP não autorizada, SDTVM, BB múltiplo, câmbio) | 283,818 | 0.03% |

The dominance of **Aleatória** keys (52.94%) is the main reason key stock overstates the number of
people: an account can generate many random keys. It is also why the ranking should be read as
“installed base / Pix-enabled accounts”, not “customers”.

## 4. Ranking — all key types (primary measure)

| # | Institution (brand) | Representative ISPB | ISPB count | Active keys | Share | PF keys | PJ keys |
|---|---|---|---|---|---|---|---|
| 1 | Nubank | 18236120 | 1 | 189,113,658 | 18.2737% | 176,833,545 | 12,280,113 |
| 2 | Caixa | 00360305 | 1 | 133,188,741 | 12.8698% | 131,635,140 | 1,553,601 |
| 3 | PicPay | 22896431 | 2 | 103,727,657 | 10.0230% | 102,773,042 | 954,615 |
| 4 | Mercado Pago | 10573521 | 1 | 84,073,882 | 8.1239% | 82,104,888 | 1,968,994 |
| 5 | Inter | 00416968 | 1 | 62,037,979 | 5.9946% | 59,079,080 | 2,958,899 |
| 6 | Bradesco | 60746948 | 1 | 58,419,075 | 5.6449% | 55,994,219 | 2,424,856 |
| 7 | Itaú | 60701190 | 2 | 53,250,298 | 5.1455% | 49,968,394 | 3,281,904 |
| 8 | Santander | 90400888 | 1 | 42,495,545 | 4.1063% | 40,194,019 | 2,301,526 |
| 9 | PagBank | 08561701 | 1 | 40,001,507 | 3.8653% | 36,644,857 | 3,356,650 |
| 10 | Banco do Brasil | 00000000 | 1 | 37,852,294 | 3.6576% | 35,968,978 | 1,883,316 |
| 11 | C6 Bank | 31872495 | 1 | 28,203,622 | 2.7253% | 24,640,041 | 3,563,581 |
| 12 | Neon | 20855875 | 1 | 23,774,862 | 2.2973% | 23,767,852 | 7,010 |
| 13 | 99Pay | 24313102 | 1 | 22,703,653 | 2.1938% | 22,703,635 | 18 |
| 14 | CloudWalk (InfinitePay) | 18189547 | 1 | 15,395,958 | 1.4877% | 13,361,729 | 2,034,229 |
| 15 | Banco Pan | 59285411 | 1 | 12,789,188 | 1.2358% | 12,789,174 | 14 |
| 16 | Sicredi | 32995755 | 99 | 12,428,957 | 1.2010% | 10,197,494 | 2,231,463 |
| 17 | Stone | 16501555 | 1 | 9,848,334 | 0.9516% | 7,142,695 | 2,705,639 |
| 18 | RecargaPay | 11275560 | 1 | 9,824,953 | 0.9494% | 9,640,890 | 184,063 |
| 19 | Will Bank | 23862762 | 1 | 6,051,705 | 0.5848% | 6,051,704 | 1 |
| 20 | Sicoob | 02038232 | 136 | 4,917,232 | 0.4751% | 3,843,117 | 1,074,115 |
| 21 | Banco do Nordeste | 07237373 | 1 | 4,730,301 | 0.4571% | 4,616,275 | 114,026 |
| 22 | XP | 33264668 | 1 | 4,425,583 | 0.4276% | 4,352,308 | 73,275 |
| 23 | Binance | 68757681 | 1 | 4,335,805 | 0.4190% | 4,333,808 | 1,997 |
| 24 | NG Cash | 40710595 | 1 | 4,216,129 | 0.4074% | 4,216,129 | 0 |
| 25 | Maree | 38372267 | 1 | 4,096,444 | 0.3958% | 4,095,467 | 977 |
| 26 | Dock | 13370835 | 1 | 4,058,543 | 0.3922% | 3,389,077 | 669,466 |
| 27 | BV | 01858774 | 2 | 3,782,094 | 0.3655% | 3,781,637 | 457 |
| 28 | Wise | 40571694 | 1 | 3,563,571 | 0.3443% | 3,537,397 | 26,174 |
| 29 | Agibank | 10664513 | 1 | 3,269,385 | 0.3159% | 3,269,383 | 2 |
| 30 | Digio | 27098060 | 1 | 2,755,454 | 0.2663% | 2,755,452 | 2 |
| 31 | Banrisul | 92702067 | 2 | 2,738,529 | 0.2646% | 2,462,112 | 276,417 |
| 32 | Brasil Card | 03130170 | 1 | 2,560,996 | 0.2475% | 2,560,660 | 336 |
| 33 | Casas Bahia Pay | 30723871 | 1 | 2,526,423 | 0.2441% | 2,526,420 | 3 |
| 34 | BRB | 00000208 | 1 | 2,098,791 | 0.2028% | 2,071,501 | 27,290 |
| 35 | BMG | 61186680 | 1 | 2,056,740 | 0.1987% | 2,051,182 | 5,558 |
| 36 | DM | 91669747 | 1 | 1,955,691 | 0.1890% | 1,955,691 | 0 |
| 37 | Mercantil | 17184037 | 1 | 1,925,150 | 0.1860% | 1,923,498 | 1,652 |
| 38 | BTG Pactual | 30306294 | 1 | 1,776,381 | 0.1716% | 1,470,369 | 306,012 |
| 39 | PagueVeloz | 03816413 | 1 | 1,583,277 | 0.1530% | 1,568,708 | 14,569 |
| 40 | Midway | 09464032 | 1 | 1,516,728 | 0.1466% | 1,516,728 | 0 |

Source for every number in the table: `ChavesPix(Data='2026-11-30')`, URL in §1, saved verbatim
as `raw/chavespix_2026-11-30.json`; brand sums in `_ranking.json` (`ranking`) and
`raw/chavespix_brand_2026-11-30.csv`. `#` is the brand rank; the ISPB column is the brand's
largest ISPB, not the only one for the six multi-ISPB brands.

The top ten hold **77.70%**, the top twenty **91.81%**, and the top twenty-eight **95.02%** of all
keys.

## 5. The 95% coverage set

Smallest ranked prefix whose cumulative share reaches 95%: **28 brands**, cut at **Wise
(0.3443%, cumulative 95.0150%)**.

| # | Institution | Active keys | Share | Cumulative |
|---|---|---|---|---|
| 1 | Nubank | 189,113,658 | 18.2737% | 18.2737% |
| 2 | Caixa | 133,188,741 | 12.8698% | 31.1434% |
| 3 | PicPay | 103,727,657 | 10.0230% | 41.1664% |
| 4 | Mercado Pago | 84,073,882 | 8.1239% | 49.2903% |
| 5 | Inter | 62,037,979 | 5.9946% | 55.2849% |
| 6 | Bradesco | 58,419,075 | 5.6449% | 60.9298% |
| 7 | Itaú | 53,250,298 | 5.1455% | 66.0753% |
| 8 | Santander | 42,495,545 | 4.1063% | 70.1816% |
| 9 | PagBank | 40,001,507 | 3.8653% | 74.0468% |
| 10 | Banco do Brasil | 37,852,294 | 3.6576% | 77.7044% |
| 11 | C6 Bank | 28,203,622 | 2.7253% | 80.4297% |
| 12 | Neon | 23,774,862 | 2.2973% | 82.7270% |
| 13 | 99Pay | 22,703,653 | 2.1938% | 84.9208% |
| 14 | CloudWalk (InfinitePay) | 15,395,958 | 1.4877% | 86.4085% |
| 15 | Banco Pan | 12,789,188 | 1.2358% | 87.6443% |
| 16 | Sicredi | 12,428,957 | 1.2010% | 88.8453% |
| 17 | Stone | 9,848,334 | 0.9516% | 89.7969% |
| 18 | RecargaPay | 9,824,953 | 0.9494% | 90.7463% |
| 19 | Will Bank | 6,051,705 | 0.5848% | 91.3310% |
| 20 | Sicoob | 4,917,232 | 0.4751% | 91.8062% |
| 21 | Banco do Nordeste | 4,730,301 | 0.4571% | 92.2632% |
| 22 | XP | 4,425,583 | 0.4276% | 92.6909% |
| 23 | Binance | 4,335,805 | 0.4190% | 93.1098% |
| 24 | NG Cash | 4,216,129 | 0.4074% | 93.5172% |
| 25 | Maree | 4,096,444 | 0.3958% | 93.9131% |
| 26 | Dock | 4,058,543 | 0.3922% | 94.3052% |
| 27 | BV | 3,782,094 | 0.3655% | 94.6707% |
| 28 | Wise | 3,563,571 | 0.3443% | 95.0150% |

### Missing from the 26-brand research list (10)

These are in the 95% set but have no lane: 99Pay, Banco Pan, RecargaPay, Will Bank, Binance, NG Cash, Maree, Dock, BV, Wise.
Together they hold **75,422,085 keys = 7.2879%** of the national stock;
their PF keys equal 7.5913% of the PF base and their PJ keys equal
1.6664% of the PJ base.

| # | Institution | ISPB | BCB segment | Active keys | Share of all keys | PF share | PJ share |
|---|---|---|---|---|---|---|---|
| 13 | 99Pay | 24313102 | Instituição de Pagamento | 22,703,653 | 2.1938% | 2.3122% | <0.0001% |
| 15 | Banco Pan | 59285411 | Banco Múltiplo | 12,789,188 | 1.2358% | 1.3025% | <0.0001% |
| 18 | RecargaPay | 11275560 | Instituição de Pagamento | 9,824,953 | 0.9494% | 0.9819% | 0.3473% |
| 19 | Will Bank | 23862762 | Sociedade de Crédito, Financiamento e Investimento | 6,051,705 | 0.5848% | 0.6163% | <0.0001% |
| 23 | Binance | 68757681 | Sociedade Corretora de TVM | 4,335,805 | 0.4190% | 0.4414% | 0.0038% |
| 24 | NG Cash | 40710595 | Instituição de Pagamento | 4,216,129 | 0.4074% | 0.4294% | 0.0000% |
| 25 | Maree | 38372267 | Instituição de Pagamento | 4,096,444 | 0.3958% | 0.4171% | 0.0018% |
| 26 | Dock | 13370835 | Instituição de Pagamento | 4,058,543 | 0.3922% | 0.3452% | 1.2632% |
| 27 | BV | 01858774 | Banco Múltiplo | 3,782,094 | 0.3655% | 0.3851% | 0.0009% |
| 28 | Wise | 40571694 | Instituição de Pagamento | 3,563,571 | 0.3443% | 0.3603% | 0.0494% |

`PF share` is the institution's PF keys divided by the 981.9M PF base; `PJ share` is its PJ keys
divided by the 53.0M PJ base.

Notes, all from the BCB record for 2026-11-30:

- **99Pay** (#13, 2.19%) is an `Instituição de Pagamento` with 99.9999% PF keys; it is the largest
  single gap after the top ten.
- **Banco Pan** (#15, 1.24%) is a `Banco Múltiplo` with 12.79M keys, almost entirely PF.
- **RecargaPay** (#18, 0.95%) is an `Instituição de Pagamento`, 98.1% PF.
- **Will Bank** (#19, 0.58%) appears as `WILL FINANCEIRA S.A.CFI - EM LIQUIDAÇÃO EXTRAJUDICIAL`.
  The keys exist, but the institution is in extrajudicial liquidation; treat its inclusion
  cautiously until its status is confirmed.
- **Binance** (#23, 0.42%) is a `Sociedade Corretora de TVM`, 99.95% PF.
- **NG Cash** (#24), **Maree** (#25), **Dock** (#26) are `Instituição de Pagamento`; Dock has the
  largest PJ book of the three (669,466 PJ keys, 16.5% of its stock).
- **BV** (#27, 0.37%) is a `Banco Múltiplo` (BCO BV + BCO Votorantim), 99.99% PF.
- **Wise** (#28, 0.34%) is an `Instituição de Pagamento` (Wise Brasil), 99.3% PF.

### Researched brands that are below the 95% line (8)

If the bar is key-stock coverage, these existing lanes are smaller than the gaps above:
Agibank (#29, 0.3159%), Banrisul (#31, 0.2646%), BRB (#34, 0.2028%), BTG Pactual (#38, 0.1716%),
Cora (#41, 0.1371%), Asaas (#50, 0.0565%), Efí (#55, 0.0425%), Safra (#64, 0.0278%).

This does not make them irrelevant — Safra and BTG have PJ books (118,046 and 306,012 PJ keys),
and Cora is 100% PJ — but they are not needed for 95% of the national key stock.

### Full research-list status

| Brand | Rank | Active keys | Share | In 95% set? |
|---|---|---|---|---|
| Itaú | 7 | 53,250,298 | 5.1455% | yes |
| Bradesco | 6 | 58,419,075 | 5.6449% | yes |
| Banco do Brasil | 10 | 37,852,294 | 3.6576% | yes |
| Caixa | 2 | 133,188,741 | 12.8698% | yes |
| Santander | 8 | 42,495,545 | 4.1063% | yes |
| Nubank | 1 | 189,113,658 | 18.2737% | yes |
| Inter | 5 | 62,037,979 | 5.9946% | yes |
| C6 Bank | 11 | 28,203,622 | 2.7253% | yes |
| PicPay | 3 | 103,727,657 | 10.0230% | yes |
| Mercado Pago | 4 | 84,073,882 | 8.1239% | yes |
| PagBank | 9 | 40,001,507 | 3.8653% | yes |
| BTG Pactual | 38 | 1,776,381 | 0.1716% | no |
| Safra | 64 | 287,344 | 0.0278% | no |
| Sicoob | 20 | 4,917,232 | 0.4751% | yes |
| Sicredi | 16 | 12,428,957 | 1.2010% | yes |
| Banrisul | 31 | 2,738,529 | 0.2646% | no |
| Neon | 12 | 23,774,862 | 2.2973% | yes |
| Stone | 17 | 9,848,334 | 0.9516% | yes |
| Efí | 55 | 440,328 | 0.0425% | no |
| Asaas | 50 | 584,335 | 0.0565% | no |
| Cora | 41 | 1,419,334 | 0.1371% | no |
| CloudWalk (InfinitePay) | 14 | 15,395,958 | 1.4877% | yes |
| XP | 22 | 4,425,583 | 0.4276% | yes |
| BRB | 34 | 2,098,791 | 0.2028% | no |
| Banco do Nordeste | 21 | 4,730,301 | 0.4571% | yes |
| Agibank | 29 | 3,269,385 | 0.3159% | no |

`In 95% set?` refers to the 28-brand total-key prefix above.

## 6. Individuals (PF)

Base: 981,898,658 PF keys (94.88% of the national stock).

| # | Institution | ISPB | Keys | Share |
|---|---|---|---|---|
| 1 | Nubank | 18236120 | 176,833,545 | 18.0093% |
| 2 | Caixa | 00360305 | 131,635,140 | 13.4062% |
| 3 | PicPay | 22896431 | 102,773,042 | 10.4668% |
| 4 | Mercado Pago | 10573521 | 82,104,888 | 8.3618% |
| 5 | Inter | 00416968 | 59,079,080 | 6.0168% |
| 6 | Bradesco | 60746948 | 55,994,219 | 5.7026% |
| 7 | Itaú | 60701190 | 49,968,394 | 5.0890% |
| 8 | Santander | 90400888 | 40,194,019 | 4.0935% |
| 9 | PagBank | 08561701 | 36,644,857 | 3.7320% |
| 10 | Banco do Brasil | 00000000 | 35,968,978 | 3.6632% |
| 11 | C6 Bank | 31872495 | 24,640,041 | 2.5094% |
| 12 | Neon | 20855875 | 23,767,852 | 2.4206% |
| 13 | 99Pay | 24313102 | 22,703,635 | 2.3122% |
| 14 | CloudWalk (InfinitePay) | 18189547 | 13,361,729 | 1.3608% |
| 15 | Banco Pan | 59285411 | 12,789,174 | 1.3025% |
| 16 | Sicredi | 32995755 | 10,197,494 | 1.0385% |
| 17 | RecargaPay | 11275560 | 9,640,890 | 0.9819% |
| 18 | Stone | 16501555 | 7,142,695 | 0.7274% |
| 19 | Will Bank | 23862762 | 6,051,704 | 0.6163% |
| 20 | Banco do Nordeste | 07237373 | 4,616,275 | 0.4701% |

95% coverage for PF needs **27 brands** (cut at Wise, cumulative 95.1491%). Missing from the
research list: 99Pay, Banco Pan, RecargaPay, Will Bank, Binance, NG Cash, Maree, BV, Wise
(7.2462% of PF keys). Compared with the total 95% set, Dock falls just below the PF cut (#28),
so the PF set is the total set minus Dock; the other 27 brands are unchanged.

## 7. Companies (PJ)

Base: 52,998,260 PJ keys (5.12% of the national stock). The PJ leaderboard is different from the
total one: the top ten hold 70.08%, and nine of the 31 brands needed for 95% are absent from the
research list.

| # | Institution | ISPB | Keys | Share |
|---|---|---|---|---|
| 1 | Nubank | 18236120 | 12,280,113 | 23.1708% |
| 2 | C6 Bank | 31872495 | 3,563,581 | 6.7240% |
| 3 | PagBank | 08561701 | 3,356,650 | 6.3335% |
| 4 | Itaú | 60701190 | 3,281,904 | 6.1925% |
| 5 | Inter | 00416968 | 2,958,899 | 5.5830% |
| 6 | Stone | 16501555 | 2,705,639 | 5.1051% |
| 7 | Bradesco | 60746948 | 2,424,856 | 4.5754% |
| 8 | Santander | 90400888 | 2,301,526 | 4.3426% |
| 9 | Sicredi | 32995755 | 2,231,463 | 4.2104% |
| 10 | CloudWalk (InfinitePay) | 18189547 | 2,034,229 | 3.8383% |
| 11 | Mercado Pago | 10573521 | 1,968,994 | 3.7152% |
| 12 | Banco do Brasil | 00000000 | 1,883,316 | 3.5535% |
| 13 | Caixa | 00360305 | 1,553,601 | 2.9314% |
| 14 | Cora | 37880206 | 1,419,334 | 2.6781% |
| 15 | Sicoob | 02038232 | 1,074,115 | 2.0267% |
| 16 | Cielo | 01027058 | 967,760 | 1.8260% |
| 17 | PicPay | 22896431 | 954,615 | 1.8012% |
| 18 | Dock | 13370835 | 669,466 | 1.2632% |
| 19 | dLocal | 25021356 | 453,773 | 0.8562% |
| 20 | Asaas | 19540550 | 392,786 | 0.7411% |

95% coverage for PJ needs **31 brands** (cut at Coop Viacredi, cumulative 95.0956%). Missing from
the research list: **Cielo (#16, 1.83%)**, Dock (#18), **dLocal (#19, 0.86%)**, Woovi (#22),
RecargaPay (#24), **iFood Pago (#25)**, Iugu (#26), Celcoin (#30), Coop Viacredi (#31)
(5.8198% of PJ keys).

The PJ gaps are a different set of institutions from the PF gaps: Cielo, dLocal, Woovi, iFood
Pago, Iugu and Celcoin are recorded by BCB as `Instituição de Pagamento`, not retail banks. If
DREX compatibility means “read a company's Pix history”, these are first-order, not long-tail.

`Coop Viacredi` is kept as a separate brand because the BCB record does not say it belongs to
Sicredi; if it does, it should be merged into Sicredi and the PJ 95% set would be 30 brands.

## 8. Transaction share — what BCB does publish

The **Relatório de Gestão do Pix 2023-2025** (published 2026-08-10, PDF at
<https://www.bcb.gov.br/content/estabilidadefinanceira/pix/relatorio_de_gestao_pix/relatorio_gestao_pix_2026.pdf>,
§2.4, pp. 21–22) gives 2025 transaction participation **by institution segment**, not by named
institution:

| Segment | 2025 share of transaction count (payer view) | 2025 share of transaction value |
|---|---:|---:|
| Instituições de pagamento (IPs) | 50% | 21.3% |
| Bancos múltiplos | 35% | 61.3% |

For comparison, the 2020 figures were 55.8% banks / 25.5% IPs by count and 74.5% / 9.7% by value.
The same report states that the HHI is below 10% for both payers and receivers (receiver-side HHI
5.3% by transaction count in 2025), i.e. a low-concentration market, and that Pix ended 2025 with
926 participating institutions (+5.6% year over year, §2.4.1). That 926 is the report's own
end-2025 count; the 2026-12-07 directory has 837 active rows with an ISPB, so the two counts are
not directly comparable.

The report's charts (`Gráfico 2.4.2` count, `2.4.3` value, `2.4.4` payer detail) use the segment
legend “Banco múltiplo, CEF”, “IPs”, “Cooperativa de crédito”, “Sociedade de crédito direto”,
“Sociedade de crédito, financiamento e investimento”, “Outros”. **No named institution appears in
the participation charts**, and the accompanying text gives only segment percentages. This is the
closest official transaction-share evidence and it cannot rank Nubank vs Caixa vs PicPay.

## 9. Data quality, caveats, cross-checks

- **Keys are not accounts and not customers.** A user can hold CPF, phone, e-mail and many random
  keys; 52.94% of the stock is `Aleatória`. The 5.49 keys/user ratio is a derived sanity check,
  not a BCB statement about accounts.
- **Key stock is a reach measure.** It says how many keys point at accounts at the institution,
  not how many transactions it processes or how much value it moves.
- **Brand aggregation is analyst-made.** BCB publishes per ISPB. Sicoob and Sicredi are cooperative
  systems with 136 and 99 ISPB; summing them is the only way to compare them with a bank. The
  underlying ISPB rows are preserved so any grouping can be challenged.
- **White-label/BaaS caveat.** One ISPB can hold accounts operated under partner brands; BCB does
  not publish account ownership, so the key stock of a banking-as-a-service provider may overstate
  that brand's own customer reach. [INFERENCE]
- **Directory vs key stock.** 36 ISPB with keys (59,974 keys, 0.006%) are absent from the
  2026-12-07 active list; 29 active directory entries have no keys in this month. This is a
  timing/definition mismatch, not a data error; it does not move any rank in the top 40.
- **Latest month.** 2026-12-31 returns an empty `value`; 2026-11-30 is the latest published month.
- **Definition of the stock.** `ChavesPix` is “estoque de chaves Pix ativas no último dia do mês”,
  by `NaturezaUsuario` and `TipoChave`. It does not distinguish keys used only for receiving from
  keys used for paying.
- **Will Bank** is flagged in liquidation in its BCB name; its inclusion is a statement about key
  stock, not about operational viability.
- **Coop Viacredi** could not be tied to Sicredi from the BCB record (see §7).

## 10. What this means for the DREX compatibility work

1. **The current 26-brand list covers 18 of the 28 brands needed for 95% of Pix key stock.**
   The ten missing brands are not long-tail: 99Pay is #13, Banco Pan #15, RecargaPay #18,
   Will Bank #19. Together they are 7.29% of all keys — more than Itaú's 5.15%.
2. **Open the next lanes in rank order:** 99Pay, Banco Pan, RecargaPay, Binance, NG Cash, Maree,
   Dock, BV, Wise; keep Will Bank last until its liquidation status is checked. For PJ, Cielo and
   dLocal come before most of the retail long tail.
3. **Do not use key stock as a transaction-share claim.** The ranking answers “which institutions
   hold the accounts/keys DREX must read”; it does not answer “which institution moves the most
   Pix value”. The BCB only publishes the latter by segment.
4. **The next research pass should target the 10 gaps' developer portals** with the same contract
   as the existing bank lanes: official API reference, OAuth scopes, mTLS/certificates, webhook
   coverage, and whether an account-level Pix statement exists. The ranking only tells you where
   to spend that effort.
5. **Re-run monthly.** `ChavesPix` is month-end data; the build script and raw file make the
   ranking reproducible with one curl.

## 11. Unverified

- BCB publishes no per-institution Pix transaction count/value or number of accounts; the only official per-institution series found is active key stock (ChavesPix).
- ChavesPix does not say whether 'Aleatoria' keys are per account or per transaction; they are 52.94% of the stock and can inflate institutions that auto-generate them.
- Brand aggregation is analyst-made. BCB publishes per ISPB only; Sicoob/Sicredi aggregate 136/99 ISPB that BCB treats as separate participants.
- Whether 'COOP VIACREDI' (102,908 PJ keys) belongs to the Sicredi system could not be confirmed from the BCB data; it is kept as a separate brand.
- 36 ISPB with key stock are absent from the 2026-12-07 active-participant list (59,974 keys total, 0.006%); they may be institutions that left Pix or list timing gaps.
- Will Bank appears as 'WILL FINANCEIRA S.A.CFI - EM LIQUIDACAO EXTRAJUDICIAL'; its current operating status and the fate of its Pix accounts were not verified.
- Account counts per institution (PixContasDICT) are only shown as a national aggregate on the BCB page; no per-participant breakdown was found.

## 12. Reproduce

```bash
mkdir -p raw
curl -sS 'https://olinda.bcb.gov.br/olinda/servico/Pix_DadosAbertos/versao/v1/odata/ChavesPix(Data=%272026-11-30%27)' \
  -o raw/chavespix_2026-11-30.json
python3 build_ranking.py        # writes CSVs and _ranking.json
python3 make_markdown.py        # writes this file
```

The `Data` parameter is an initial date; to get a single month, use the latest month (the API
returns all months from the given date onward). The response for 2026-11-30 has no pagination
link.

## Source URLs

- <https://olinda.bcb.gov.br/olinda/servico/Pix_DadosAbertos/versao/v1/odata/ChavesPix(Data='2026-11-30')>
- <https://olinda.bcb.gov.br/olinda/servico/Pix_DadosAbertos/versao/v1/documentacao>
- <https://olinda.bcb.gov.br/olinda/servico/Pix_DadosAbertos/versao/v1/odata/>
- <https://dadosabertos.bcb.gov.br/dataset/pix>
- <https://www.bcb.gov.br/estabilidadefinanceira/pix-em-numeros-estatisticas>
- <https://www.bcb.gov.br/content/estabilidadefinanceira/pix/relatorio_de_gestao_pix/relatorio_gestao_pix_2026.pdf>
- <https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix_pdf/lista-participantes-instituicoes-em-adesao-pix-20261207.pdf>
- <https://www.bcb.gov.br/content/estabilidadefinanceira/participantes_pix/lista-participantes-instituicoes-em-adesao-pix-20261207.csv>
- <https://olinda.bcb.gov.br/olinda/servico/Pix_DadosAbertos/versao/v1/odata/PixUsuariosCadastradosDICT>
