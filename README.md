# DREX

One person's or one company's Pix history, across every bank account they
hold, in a single SQLite file. Each entry is keyed by the `endToEndId` the Pix
arrangement itself assigned to the transaction, the way a commit is keyed by
its sha.

DREX is not Banco Central do Brasil's Drex, the digital real (CBDC) project the
Banco Central named on 2023-08-07
([BCB](https://www.bcb.gov.br/detalhenoticia/17946/nota)), and has no
affiliation with Banco Central do Brasil or any bank. It is not a bank, a
payment institution or a Pix participant, and cannot move money. Pix is a mark
owned by Banco Central do Brasil. The owner chose the name knowing it is the
Banco Central's; what that means for publishing under it is in
[the brand section](docs/COMPLIANCE.md#6-brand).

```
$ drex log --oneline
38zITSRE 2026-12-07 15:00 - R$ 91,90 MARIA DA SILVA [Banco do Brasil]
VALCfCla 2026-12-02 20:03 + R$ 1.250,00 ANA SOUZA [Nubank pessoal]
i501Cl4V 2026-12-02 15:10 - R$ 25,00 - [Banco do Brasil]
```

## What is here

| Path | What |
|---|---|
| [`docs/CONTRACT.md`](docs/CONTRACT.md) | The API and data model. Server and app both follow it. |
| `server/` | The API service: Bun, TypeScript, `bun:sqlite`, no runtime dependencies. |
| `android/` | The Android app: Kotlin, Jetpack Compose. Timeline, entry detail, accounts, receipt sharing with on-device OCR, export and agent access. |
| `ios/` | The iPhone and iPad app: Swift, SwiftUI, the same screens and texts. |
| [`docs/CONNECTORS.md`](docs/CONNECTORS.md) | How data gets in, per connector and per bank, and what each one cannot do. |
| [`docs/BANKS.md`](docs/BANKS.md) | Compatibility matrix for 43 institutions and the build plan it implies. |
| [`docs/COMPLIANCE.md`](docs/COMPLIANCE.md) | Regulatory position, LGPD, Open Finance, brand, Google Play, security baseline. Not legal advice. |
| [`docs/research/`](docs/research/README.md) | The research notes behind both documents, with sources. |

## iPhone and iPad

`ios/` is the same app for iOS 17 and later: history, filters and search, entry detail, unconfirmed movements,
accounts, exports, agent tokens, and receipts read on the phone (text, PDF, or a picture through Apple's Vision).
Its texts come from the Android resources (`ios/tools/strings.py`), its look and typefaces too.

What differs, and why: an app that is sideloaded with a free Apple ID cannot put itself in the share sheet, so a
receipt comes in through **Add receipt** (paste, choose a picture, choose a file) or a PDF's **Open in**. iOS offers
no way to forbid screenshots; the app covers itself in the app switcher instead.

The [iOS workflow](.github/workflows/ios.yml) builds `drex.ipa` on a GitHub Mac, unsigned by any Apple account, and
uses the app in a simulated iPhone, against the sample data and against this repository's server. Install the IPA
with [SideStore](https://sidestore.io), [AltStore](https://altstore.io) or [Sideloadly](https://sideloadly.io) and
your own Apple ID; a free one has to renew the app every 7 days.

```sh
cd ios
swift test --package-path DrexCore   # the rules, on a Mac or on Linux
xcodegen generate                    # Drex.xcodeproj, on a Mac with Xcode 26
```

## How data gets in

The DREX server never calls a bank; the optional `server/scripts/poll-pix.ts` poller calls the holder's bank with the holder's own API credentials. Something outside pushes into one of four endpoints,
each authorized by a per-account ingest token:

| Connector | Covers | Carries the Pix id |
|---|---|---|
| Shared receipt (the app turns text, PDF or image into text on the phone) | Any bank, in and out | Yes |
| Banco Central API Pix webhook | Received Pix tied to a `txid`, company accounts | Yes |
| Open Finance transactions (through an authorized participant or aggregator) | In and out | No: rows wait as *unconfirmed* until a receipt or webhook confirms them |
| Canonical JSON push (from a script calling a bank's own API) | Whatever that API exposes | Yes |

Accounts must belong to the owner's own CPF, or to the same CNPJ root.

## Run the server

```sh
cd server
bun install
bun run start                                   # http://127.0.0.1:8080, ./drex.db
bun run demo -- --url http://127.0.0.1:8080     # sample owner, accounts and entries; prints the owner token
                                                # (a second run finds the owner and changes nothing)
bun src/cli.ts log --oneline                    # the history, straight from the file
sqlite3 drex.db 'select e2e_id, direction, amount_cents, counterparty_name from pix'
```

Environment: `DREX_DB`, `DREX_HOST` (default `127.0.0.1`), `PORT`,
`DREX_PUBLIC_URL`, `DREX_ADMIN_TOKEN` (mandatory once the instance is
reachable from outside). It is meant to sit behind a reverse proxy that
terminates TLS and the bank's mutual TLS for webhooks.

`drex log` takes the filters of `GET /v1/pix` (`drex log --help`); `--json`
prints the same document. Exit codes: 0 done, 1 configuration or data error,
2 invalid command line.

Checks: `bun test` and `bun run check`. The tests also cover the links in the
Markdown files and in `site/`, and write only to `server/.tmp/`.

## Hand the history to an agent

Create a read-only token (`POST /v1/tokens`, or the app's Export screen) and
give the agent the base URL and that token. `GET /v1/agent` describes the
schema and the read endpoints; `GET /v1/export?format=jsonl|csv|json|sqlite`
returns the whole filtered history.

## Install the app

**[Download drex.apk](https://github.com/VeigaPunk/drex/raw/downloads/drex.apk)**
(Android 8.0 or newer). Open it on the phone and allow the install. The
[`downloads` branch](https://github.com/VeigaPunk/drex/tree/downloads) has the
checksum and signing certificate.

## Build the app

```sh
cd android
ANDROID_HOME=~/Android/Sdk ./gradlew :app:assembleDebug :app:testDebugUnitTest
# app/build/outputs/apk/debug/app-debug.apk
```

The app can connect to a server, create an owner, or open with bundled sample
data. From the emulator, a server on the host is `http://10.0.2.2:<port>`
(cleartext is allowed in debug builds only).

## The site

`site/` is static and has no build step. GitHub Pages serves it at
<https://veigapunk.github.io/drex/>, the address its canonical link, sitemap and
`robots.txt` name; `vercel.json` can serve the same files elsewhere, and that
copy still points search engines at the Pages address.
