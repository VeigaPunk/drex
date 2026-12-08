# pixhist — security baseline for Pix webhooks and financial history at rest

**Date:** 2026-12-07  
**Scope:** a self-hostable service that receives Pix webhooks, stores one owner's Pix history in SQLite, and serves it to an Android app and to read-only agents.  
**Method:** primary sources only (BCB, PSP developer portals, OWASP, SQLite/SQLCipher/Zetetic, Android/Google, kernel/cryptsetup, restic). Every factual claim is followed by a source marker `[S#]`; the full URL table is in §9. Statements I derived rather than read are marked `[INFERENCE]`. Gaps are listed in §8.

This is a baseline, not a certification. It answers the specific questions in the assignment and ends with a prioritized MUST / SHOULD / LATER control list (§10.2).

---

## 0. Direct answers

| Question | Short answer |
|---|---|
| Which BCB security document is current? | The Pix security requirements are now **Manual de Segurança do SFN, Volume II: Segurança do Pix, versão 6.01, 9/11/2026** `[S1]`. It incorporated the former standalone **Manual de Segurança do Pix v3.7 (5/6/2025)**; the change history records the incorporation in v6.00 (2/6/2026) `[S1]`. The API-level security requirements for the Pix API are in **Manual de Padrões para Iniciação do Pix v2.10.0, §3.1** `[S2]`. |
| TLS versions and ciphers? | For the direct participant connection to Pix (ICOM/SPI/DICT): **HTTP/1.1 only**, **TLS 1.2 or higher**, **mutual TLS mandatory**, minimum cipher suite **ECDHE-RSA-AES-128-GCM-SHA256 (0xC02F)** — ECDHE key exchange, RSA authentication, AES-128-GCM, SHA-256 MAC `[S1 §2]`. The merchant-facing **API Pix** additionally requires TLS 1.2+ with forward secrecy and OAuth 2.0 + mTLS `[S2 §3.1 items 1-2]`. For pixhist's own public endpoints, use TLS 1.3 with TLS 1.2 fallback and AEAD/forward-secret suites `[S17]`. |
| Is mTLS required on webhook callbacks? | Yes for BCB API Pix: "as notificações … trafegarão utilizando um canal mTLS" `[S2 §3.1 item 9]`. PSP practice differs: Efí and Inter require/validate mTLS `[S6][S8][S9]`; Sicoob's current webhook page offers IP allowlist **or** mTLS on request `[S11]`; Asaas and Mercado Pago do not use mTLS and instead use a token/header or HMAC signature `[S13][S14][S15]`. |
| Certificate requirements? | Direct Pix participants (PSPs) use **ICP-Brasil SPB** certificates, separated by purpose: **CERTPIC** for connection authentication and **CERTPIA** for message signing; certificates are exclusive to the Pix environment; private keys must be in an **HSM or equivalent** `[S1 §1.1(c), §5.1, §5.3]`. API Pix client certificates may be PSP-issued or from an external AC, but **self-signed client certificates are not accepted** `[S2 §3.1 item 2(a)]`; access tokens are certificate-bound per RFC 8705 `[S2 §3.1 item 2(c)-(d)]`. A webhook receiver such as pixhist is **not** a Pix participant and does not need CERTPIC/CERTPIA; it needs a publicly trusted TLS server certificate and must pin/validate the PSP's client CA `[INFERENCE]` — supported by Efí's published private CA chain `[S6][S7]` and Inter's `ca.crt` procedure `[S8]`. |
| How does a receiver know a callback really came from the PSP? | Require and verify the client certificate at the TLS terminator (chain to the PSP's pinned CA, validity, clientAuth EKU, CN/issuer/SPKI allowlist, revocation), bind the certificate to the account's PSP, and require the per-account path secret. Then validate the payload schema and use `(e2e_id, account_id)` idempotency. IP allowlists and URL secrets are defense in depth, not substitutes for mTLS `[S2 §3.1 item 9][S6][S8][S9][S18]`. I found no signature field for the BCB API Pix webhook payload in the API Pix 2.11.0-rc1 OpenAPI file; mTLS is the authentication mechanism `[S4][S2 §3.1 item 9]`. |
| Which PSPs offer a no-mTLS option? | **Sicoob** documents an IP allowlist or on-request mTLS for webhook pushes `[S11]`; **Asaas** uses an `asaas-access-token` header plus official IPs `[S13][S14]`; **Mercado Pago** uses an `x-signature` HMAC-SHA256 header `[S15]`. **Efí** requires mTLS and offers IP allowlist + URL secret only as additional layers `[S6]`; **Inter** documents mTLS via its `ca.crt` `[S8][S9]`. |
| OWASP API Security Top 10 edition and mapping? | Current edition is **2023** (`API1:2023` … `API10:2023`) `[S16]`; the concrete pixhist mapping is §5. |
| SQLite encryption options? | **SQLCipher** (Community BSD-style with attribution; Commercial from **US$999/application/year**; Enterprise/FIPS available) `[S20][S21][S22]`; **SQLite SEE** (proprietary perpetual source licence, **US$2,000** one-time; US$3,500 with one year of support; AES-256-OFB recommended) `[S23][S24]`; **filesystem/block encryption** (LUKS2/dm-crypt, fscrypt, ZFS native encryption, Android FBE) with no SQLite-level licence `[S27][S28]`. |
| Android token storage and Jetpack Security status? | Store tokens wrapped by a non-exportable **Android Keystore** AES-GCM key `[S30]`. **Jetpack Security Crypto is deprecated**: all `androidx.security:security-crypto` APIs were deprecated in 1.1.0-alpha07 (9/4/2025) and 1.1.0-beta01 (4/6/2025) "in favour of existing platform APIs and direct use of Android Keystore"; 1.1.0 stable (30/7/2025) remains deprecated `[S31]`. Do not build new code on `EncryptedSharedPreferences`/`EncryptedFile`. |
| Secure backup of a single SQLite file? | Use a consistent snapshot (`sqlite3_backup` / `VACUUM INTO` / `sqlite3_rsync`), never a bare copy of the live main file while WAL is active `[S25][S26]`; encrypt the backup with restic/borg/age, keep the key separate, run restore drills, and propagate owner deletion to backups `[S29]`. |

---

## 1. Regulatory frame and which document actually applies

### 1.1 The Pix rules

- The Pix arrangement is regulated by **Resolução BCB nº 1, de 12/8/2020**; the SPI by **Resolução BCB nº 195, de 3/3/2022** `[S1, "Sobre o Pix e o SPI"]`.
- The security manual is part of that regulation: it states it is "parte integrante da regulamentação do ecossistema tecnológico de pagamentos instantâneos brasileiro – Pix, bem como da regulamentação do Sistema de Pagamentos Instantâneos – SPI" `[S1, "Sobre o Pix e o SPI"]`.

### 1.2 Current version (as of 2026-12-07)

- **Manual de Segurança do SFN — Volume II: Segurança do Pix — Versão 6.01 — Brasília, 9 de novembro de 2026** `[S1]`. The cover also carries the label "Documento Interno"; it is nevertheless published on `bcb.gov.br` and is the latest dated volume. Its revision history says:
  - **v3.7, 5/6/2025**: last standalone Pix manual revision listed (Pix por aproximação, certificate deactivation, Token Bucket, audit data) `[S1, "Histórico de revisão"]`.
  - **v6.00, 2/6/2026**: "Inclusão do Volume II – Segurança do Pix"; IP allowlist for ICOM; certificate separation by purpose; prohibition on storing private keys for history `[S1]`.
  - **v6.01, 9/11/2026**: cyber-security good practices; ITP in revocation checks; certificate deactivation/revocation adjustments `[S1]`.
- **Comunicado nº 45.351, de 8/6/2026** announces publication of version 6.00 of the Manual de Segurança do SFN `[S5]`.
- The API Pix layer is specified by **Manual de Padrões para Iniciação do Pix, versão 2.10.0** (the PDF also points to a 2.11.0-rc1) `[S2]`. Its **§3.1 "Requisitos de segurança obrigatórios"** is the security section that applies to the PSP's Pix API.
- The API Pix OpenAPI repository explicitly says: "Os aspectos de segurança da API Pix transcendem o escopo deste repositório. Maiores detalhes sobre segurança podem ser encontrados no Manual de Padrões Para Iniciação do Pix e no Manual de Segurança do Pix" `[S3]`. In other words, **there is no self-contained security section in the OpenAPI file**; the OpenAPI file declares the OAuth2 `clientCredentials` scheme and the `webhook.read`/`webhook.write` scopes, but not TLS/mTLS or certificate rules `[S4]`.

### 1.3 Who pixhist is in this chain

`[INFERENCE, strongly implied by the documents]` pixhist is a **user receiver / merchant-side integration**, not a Pix participant (PSP) and not a direct participant in the SPI/RSFN. Consequences:

1. The BCB requirements for **ICP-Brasil SPB participant certificates, HSM key custody, ICOM IP allowlists, and the SPI/DICT audit-retention rules (2 years for DICT queries, 10 years for SPI and DICT writes/incidents)** apply to PSPs, not to pixhist `[S1 §7.2-7.4]`.
2. pixhist cannot register a BCB API Pix webhook directly with the BCB; it registers a webhook with **its PSP** (`PUT /webhook/{chave}` on the PSP's API Pix), and the PSP calls the receiver `[S2 §6.5.4]`.
3. The PSP's webhook security requirements (mTLS with the PSP's CA, optional IP allowlist, optional URL secret) do apply to pixhist: Efí and Inter require the configured validation to deliver, while Sicoob offers IP allowlist or mTLS as additional controls `[S6][S8][S11]`.
4. If pixhist ever becomes a PSP or a direct participant, the full participant regime applies: ICP-Brasil SPB certificates, CERTPIC/CERTPIA separation, HSM, revocation process, and the audit-retention rules in §7 of `[S1]`.

This distinction matters for product claims: the `bcb_pix_webhook` connector in the contract receives the **API Pix webhook body produced by a PSP**, but the transport endpoint is the PSP's merchant webhook, not a BCB-operated endpoint.

### 1.4 Deadlines that are not pixhist's, but signal the direction

The v6.01 manual sets participant deadlines: items a, b, e, f, g of §1.1 by **7/2/2027**; items c (HSM/key management) and d (SOC/monitoring) by **8/3/2027** `[S1 §1.1]`. These are participant obligations, not a pixhist compliance deadline, but they show that HSM-backed keys, Zero Trust, quarterly access review, 24×7 monitoring and semiannual penetration tests are the expected baseline for the ecosystem.

---

## 2. Transport security

### 2.1 What the BCB requires

From `[S1 §2]` (verbatim points):

- Connection to the Pix APIs **exclusively via HTTP/1.1**.
- Encryption with **TLS 1.2 or higher**.
- **Mutual authentication mandatory** at connection establishment.
- Support at minimum **ECDHE-RSA-AES-128-GCM-SHA256 (0xC02F)**, i.e.:
  - key exchange: ECDHE
  - authentication: RSA
  - symmetric encryption: AES-128-GCM
  - MAC: SHA-256
- HTTP clients must respect DNS TTLs `[S1 §2]`.

From `[S2 §3.1]` (API Pix):

- TLS 1.2+, **only cipher suites that provide forward secrecy** (item 1).
- **OAuth 2.0 (RFC 6749) with mTLS (RFC 8705)** for API authentication (item 2).
- Client certificates may be issued by the PSP itself or by external ACs, as each PSP defines; **self-signed client certificates are not accepted** (item 2(a)).
- Both the Authorization Server and the Resource Server implement mTLS (item 2(b)).
- The Authorization Server binds the client certificate to the access token ("Client Certificate-Bound Access Tokens", RFC 8705 §3) and the Resource Server verifies the certificate thumbprint matches the TLS-authenticated certificate (proof-of-possession) (items 2(c)-(d)).
- The OAuth flow is **Client Credentials**; scopes map to profiles (items 2(e)-(f)).
- The API must guarantee **confidentiality and integrity in transit and at rest** (item 6).
- Audit logs of API access for **at least 1 year** (item 7).
- **Webhook notifications use an mTLS channel**; the certificates used for mutual authentication on the webhook TLS channel are recommended to be the same as the API Pix certificates, and other certificates are allowed by agreement between PSP and receiver (item 9).

### 2.2 What pixhist should run

For its own public endpoints (owner/read API and webhook receiver):

- **TLS 1.3 preferred, TLS 1.2 minimum**; disable TLS 1.0/1.1 and SSLv2/SSLv3 `[S17]`.
- Only **AEAD, forward-secret** suites. For TLS 1.2, ECDHE + AES-GCM or ChaCha20-Poly1305; no RSA key transport, no static DH/ECDH, no CBC (OWASP recommends avoiding CBC) `[S17]`.
- Keep at least one suite compatible with the BCB minimum `ECDHE-RSA-AES-128-GCM-SHA256` if a PSP's client is old `[S1 §2]`.
- Disable TLS 1.3 **0-RTT** for state-changing endpoints; 0-RTT is replayable `[S17]`.
- HSTS on the public host; API-only endpoints should not serve plaintext HTTP (fail, not redirect, is acceptable for APIs) `[S17]`.
- OCSP stapling, session ticket rotation, and a certificate renewal process `[S18]`.
- **HTTP/1.1 compatibility**: the BCB participant rule is HTTP/1.1 only; a PSP webhook sender may use HTTP/1.1. Terminate HTTP/2 at the edge if you like, but proxy to the app over HTTP/1.1 and do not require HTTP/2 `[S1 §2][INFERENCE]`.

nginx skeleton (TLS and proxy; the mTLS part is expanded in §4):

```nginx
# /etc/nginx/conf.d/pixhist.conf
ssl_protocols TLSv1.2 TLSv1.3;
ssl_ciphers 'ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-ECDSA-CHACHA20-POLY1305:ECDHE-RSA-CHACHA20-POLY1305';
ssl_prefer_server_ciphers off;

server {
    listen 443 ssl;
    # On nginx >= 1.25.1, add "http2 on;" here if HTTP/2 is desired.
    server_name pixhist.example.com;

    ssl_certificate     /etc/letsencrypt/live/pixhist.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/pixhist.example.com/privkey.pem;
    ssl_trusted_certificate /etc/letsencrypt/live/pixhist.example.com/chain.pem;
    ssl_stapling on;
    ssl_stapling_verify on;
    resolver 1.1.1.1 8.8.8.8 valid=300s;

    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Content-Type-Options nosniff always;
    add_header Cache-Control "no-store" always;

    client_max_body_size 5m;          # receipt limit; tighten JSON ingest separately
    proxy_read_timeout 30s;
    proxy_send_timeout 30s;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        # Do not trust a client-supplied proxy identity header:
        proxy_set_header X-Client-Verify "";
        proxy_set_header X-Client-DN "";
    }
}
```

Caddy skeleton:

```caddyfile
pixhist.example.com {
    encode zstd gzip
    header {
        Strict-Transport-Security "max-age=31536000; includeSubDomains"
        X-Content-Type-Options "nosniff"
        Cache-Control "no-store"
    }
    reverse_proxy 127.0.0.1:8080
}
```

Caddy's default minimum is TLS 1.2 and maximum TLS 1.3; its defaults are secure and explicitly changing ciphers is rarely necessary `[S19]`. If you must pin protocols: `tls { protocols tls1.2 tls1.3 }` `[S19]`.

### 2.3 Certificates: participant vs receiver

**Direct Pix participants (PSPs):**

- ICP-Brasil certificates in the **SPB standard**, used **exclusively in the Pix environment**, restricted to the purpose for which they were issued. A connection-authentication certificate (**CERTPIC**) cannot be used for message signing (**CERTPIA**), and vice versa `[S1 §5.1]`.
- Pix-environment certificates cannot be used in other environments such as SPB and MES `[S1 §5.1]`.
- Private keys must be protected by an **HSM or equivalent** with extraction resistance and administrative segregation `[S1 §1.1(c)]`.
- Revocation is checked by an asynchronous but frequent process; participants should implement similar checks. If revocation cannot be checked because of an external failure, BCB certificates may be temporarily accepted, but QR-code certificates must be rejected if revoked or unverifiable `[S1 §5.6]`. For an internet-facing webhook, fail closed is the safer choice `[INFERENCE]`.
- Certificates (including deactivated ones) and public keys must be retained for historical validation; **private keys must not be stored for history** `[S1 §7.1]`.

**API Pix clients (merchants):**

- Client certificates may be issued by the PSP or external ACs; **self-signed client certificates are not accepted** `[S2 §3.1 item 2(a)]`.
- The certificate is bound to the OAuth access token (RFC 8705) and the resource server checks proof-of-possession `[S2 §3.1 item 2(c)-(d)]`.
- In practice: Efí issues a `.p12` per environment (max 5 per environment; one certificate can serve multiple applications) `[S35]`; Inter provides the integration keys/certificate in the portal and a `ca.crt` for callbacks `[S36][S8]`; Sicoob requires an **ICP-Brasil A1 e-CPF/e-CNPJ** with the **Client Authentication EKU (1.3.6.1.5.5.7.3.2)** and registers only the public key in the portal `[S12]`.

**Webhook receiver (pixhist):**

- The receiver's server certificate must be a normal, publicly trusted TLS certificate for the webhook hostname. Efí explicitly says to obtain a valid SSL certificate from a CA (Certbot is acceptable) `[S6]`. Inter says the callback endpoint must be HTTPS `[S8]`.
- The receiver validates the **PSP's client certificate**. This is a private/PSP-specific trust anchor, not a public CA:
  - **Efí** publishes its webhook certificate chains at `https://certificados.efipay.com.br/webhooks/certificate-chain-prod.crt` (production) and `.../certificate-chain-homolog.crt` (homologation) `[S6]`. On 2026-12-07 the production chain contained a leaf `CN=webhook.efipay.com.br`, issuer `CN=Efi Pay Root CA`, validity **2023-05-25 → 2033-05-22**, and a self-signed root `CN=Efi Pay Root CA` `[S7, observed with OpenSSL]`. Treat the downloaded chain as the trust anchor and verify it out of band; do not expect public trust. Note: the leaf in the published chain has `Basic Constraints: CA:TRUE, pathlen:0`, `Key Usage: Digital Signature, Certificate Sign, CRL Sign`, `SAN: DNS:*.efipay.com.br`, and **no Extended Key Usage** (observed with OpenSSL). That is unusual for a client leaf; a validator that hard-requires `clientAuth` EKU or `CA:FALSE` may reject Efí. Pin the chain and verify issuer/CN/SAN instead, and test the exact chain `[S7]`.
  - **Inter** provides a `ca.crt` in the Internet Banking area under **"Certificado Webhook"**; the callback server must validate the origin with that public key `[S8]`.
  - **Sicoob** requires an ICP-Brasil A1 certificate for API calls; for webhooks it says additional security may be configured (IP whitelist or mTLS through its support team) `[S11][S12]`. The exact webhook CA/certificate is not published in the page I read; confirm with Sicoob (see §8).
- **pixhist does not need an ICP-Brasil SPB certificate** unless it becomes a direct Pix participant. It must not tell users otherwise. `[INFERENCE]`

---

## 3. Callback authenticity

### 3.1 What the BCB API Pix webhook is

- Registration: `PUT /webhook/{chave}` with a `webhookUrl`; each webhook is associated with one Pix key; only Pix associated with a `txid` generate callbacks `[S2 §6.5.4][S4]`.
- Payload shape used by the contract: `{"pix":[{ "endToEndId", "txid", "valor", "horario", "chave", "infoPagador", "pagador", "devolucoes" }]}`; each `devolucoes[]` element has an `rtrId` `[S2 §6.5.4][S4]`.
- The API Pix OpenAPI file defines the webhook management endpoints and the OAuth2 scopes (`webhook.read`, `webhook.write`); I found **no payload signature** field or signature header in the 2.11.0-rc1 file `[S4]`.
- Security is the mTLS channel: `[S2 §3.1 item 9]` says webhook notifications use an mTLS channel. I found no BCB-defined HMAC over the webhook body in the material I read. Therefore, for the BCB-style connector, **mTLS plus the unguessable path secret is the authentication**; idempotency is the replay defense `[INFERENCE]`.

This differs from some PSPs' generic webhooks, which do have an HMAC signature (Mercado Pago) or a shared token header (Asaas) `[S13][S15]`.

### 3.2 Concrete receiver validation algorithm

For `POST /v1/hooks/{ingest_token}/pix`:

1. **TLS layer (proxy).** Require a client certificate. Verify the chain against the PSP's pinned CA/chain. Reject the handshake or return 403 before reading the body if no certificate or verification fails. Enforce TLS 1.2+ `[S1 §2][S2 §3.1 item 9][S6][S8][S18]`.
2. **Certificate profile.** Check:
   - validity period;
   - `keyUsage` includes `digitalSignature`;
   - `extendedKeyUsage` includes `clientAuth` **where the PSP certificate defines EKU**. Efí's published leaf has no EKU (observed in §2.3), so do not hard-require `clientAuth` for that chain; pin issuer/CN/SAN instead `[S7]`;
   - issuer and subject/CN (or SPKI/SHA-256 fingerprint) match the expected PSP;
   - revocation if the PSP publishes CRL/OCSP; otherwise pin the CA and monitor PSP bulletins.
   These checks belong in the proxy where possible and in the app as a second check `[INFERENCE]`. Efí's chain and Inter's `ca.crt` are the concrete anchors `[S6][S7][S8]`.
3. **Identity binding.** Map the verified certificate to a PSP identity and require it to match the account's connector/ISPB. A valid Efí certificate must not be accepted for an Inter account. The account row already carries `ispb` and `connector`; the webhook path resolves the account via the ingest token `[contract] [INFERENCE]`.
4. **Path secret.** Look up `phk_ingest_…` by SHA-256 hash in constant time; reject unknown, revoked, or `disconnected_at IS NOT NULL` accounts. The token is a capability URL: it grants write to exactly one account. Do not log it; see §3.4 `[contract] [INFERENCE]`.
5. **Payload validation.** Enforce size and item-count caps. Validate:
   - `endToEndId` against `^[ED][0-9]{8}[0-9]{12}[A-Za-z0-9]{11}$`;
   - `valor` parses to a positive integer in centavos;
   - `horario` is RFC 3339;
   - `devolucoes[].rtrId` starts with `D` and status is settled;
   - `holder_document` (if present) does not contradict the owner;
   - unknown fields are rejected per the contract.
6. **Idempotency and conflict.** Primary key `(e2e_id, account_id)`. A repeated webhook is `duplicate` → 200, not a new row. Same id with different amount/direction is `conflict` → item-level rejection. This is the replay defense; the BCB webhook does not define a nonce `[contract][S4]`.
7. **Respond fast.** Return 200 after durable enqueue/commit; do not hold the PSP connection for PDF/OCR or external work. PSPs such as Asaas retry on failures, so slow handlers amplify load `[S13]`.
8. **Logging.** Log the outcome, account id, e2e id, and certificate fingerprint; never the token, `Authorization`, full payload, or counterparty document. Alert on repeated verification failures `[INFERENCE]`.

### 3.3 PSP-by-PSP matrix

| PSP / source | Transport authentication | Additional validation offered | No-mTLS alternative? | Notes / exact identifiers |
|---|---|---|---|---|
| **BCB API Pix (PSP → receiver)** | mTLS mandatory; TLS 1.2+; certificate may be same as API Pix or other by agreement `[S2 §3.1 item 9]` | None defined at the BCB payload level; path secret is the receiver's own control | No | `PUT /webhook/{chave}`, `webhookUrl`; payload `{"pix":[...]}` `[S2 §6.5.4][S4]` |
| **Efí** | **mTLS mandatory**; the server must reject a request without the Efí certificate; Efí first calls without a certificate to verify the server rejects it, then calls with the certificate; TLS 1.2 minimum `[S6]` | **IP allowlist** (documented current IP `34.193.116.226`) and **HMAC/secret in the webhook URL** (a static identification value appended as a query parameter, not a payload signature) `[S6][INFERENCE]` | **No** | Published chains: `https://certificados.efipay.com.br/webhooks/certificate-chain-prod.crt` / `...-homolog.crt` `[S6]`. Production leaf `CN=webhook.efipay.com.br`, issuer/root `CN=Efi Pay Root CA`, valid 2023-05-25 → 2033-05-22 `[S7]` |
| **Inter** | Webhook callbacks validated with Inter's `ca.crt`, downloaded from Internet Banking → "Minhas integrações" → "Certificado Webhook"; HTTPS endpoint; TLS 1.2 minimum `[S8]` | Published callback IP ranges/CIDRs and a Java reference server `[S8][S10]` | **No no-mTLS option documented** | Example callback IPs: `64.215.22.0/24`, `104.129.194.0/23`, `3.22.50.76` (full list in `[S8]`). The official Node example uses `requestCert: true`, `ca: ca.crt`, and rejects `!req.client.authorized` `[S9]` |
| **Sicoob** | General text says "as notificações oriundas do Sicoob ao usuário recebedor trafegarão utilizando um canal mTLS" `[S11]`; but the webhook section says additional security is **optional**: IP block whitelist **or** mTLS on request via support `[S11]` | IP whitelist or mTLS, configured by Sicoob support `[S11]` | **Yes, effectively** (IP allowlist; mTLS is opt-in) | `PUT /webhook/{chave}`; the callback endpoint must accept POST and contain the suffix `/pix`; Sicoob appends `/pix` to the registered URL `[S11]`. API calls require ICP-Brasil A1 with clientAuth EKU `[S12]`. The contradiction between the two sections is an open question — see §8 |
| **Asaas** | **No mTLS** documented; `POST` to the configured URL with an authentication token header `asaas-access-token` `[S13]` | Official IP allowlist: `52.67.12.206`, `18.230.8.159`, `54.94.136.112`, `54.94.183.101` `[S14]` | **Yes** (token header + IP allowlist) | Do not use an Asaas API key as the webhook `authToken` `[S13]` |
| **Mercado Pago** | **No mTLS** documented; `x-signature` HMAC-SHA256 header with an application secret `[S15]` | Timestamp tolerance; manifest `id:[data.id_url];request-id:[x-request-id_header];ts:[ts_header];`; compare `v1` HMAC `[S15]` | **Yes** (HMAC signature) | QR Code notifications cannot be verified with the secret signature; Mercado Pago directs users to support for those `[S15]` |

**Interpretation.** "No-mTLS" does not mean "no authentication": Asaas uses a bearer-like shared token and Mercado Pago uses a keyed HMAC. Both are acceptable only if the secret is high-entropy, rotated, compared in constant time, and never placed in logs. IP allowlists alone are not authentication because they are not cryptographic and can change `[INFERENCE]`.

### 3.4 Reverse-proxy patterns for mTLS termination

**Recommended architecture:**

```
PSP ──TLS 1.2+ / mTLS──▶ nginx or Caddy (public 443)
                              │  verified client cert identity
                              │  loopback or Unix socket only
                              ▼
                        pixhist (127.0.0.1:8080)
```

- Terminate TLS at the proxy; bind pixhist to `127.0.0.1` or a Unix socket; firewall the app port.
- The proxy is the only component that can assert "client certificate verified". The app must trust a **proxy-set** header (for example `X-Client-Verify`) and must strip any inbound copy of that header. If an attacker can reach the app directly, the header is forgeable `[INFERENCE]`.
- Prefer a **dedicated hostname** for webhooks (for example `pixhook.example.com`) where the entire server block requires a client certificate. This avoids path-based optional mTLS mistakes.

**nginx.** Efí publishes an nginx example: `ssl_client_certificate` with its chain, `ssl_verify_client optional`, `ssl_verify_depth 3`, and inside the webhook location `if ($ssl_client_verify != SUCCESS) { return 403; }` `[S6]`. The same page also shows Apache `SSLVerifyClient require` and Node `requestCert: true, rejectUnauthorized: true, minVersion: "TLSv1.2"` `[S6]`.

A safer dedicated-server version:

```nginx
server {
    listen 443 ssl;
    server_name pixhook.example.com;

    ssl_certificate     /etc/letsencrypt/live/pixhook.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/pixhook.example.com/privkey.pem;

    # Trust anchor for the PSP's client certificates.
    ssl_client_certificate /etc/pixhist/psp-chain.pem;
    ssl_verify_client on;          # require and verify
    ssl_verify_depth 3;

    # Optional: revocation list if the PSP publishes one.
    # ssl_crl /etc/pixhist/psp.crl;

    location /v1/hooks/ {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Client-Verify $ssl_client_verify;
        proxy_set_header X-Client-DN      $ssl_client_s_dn;
        proxy_set_header X-Client-Issuer  $ssl_client_i_dn;
    }

    location / {
        return 404;                # no non-webhook routes on this host
    }
}
```

Semantics from the nginx documentation `[S18]`:

- `ssl_verify_client on` requires a client certificate and verifies it; `optional` requests one and verifies if present; `optional_no_ca` requests one but does not verify it (only for external verification).
- The verification result is in `$ssl_client_verify` (`SUCCESS`, `NONE`, `FAILED:…`).
- `ssl_client_certificate` lists the trusted CA certificates and sends the list to clients; `ssl_trusted_certificate` is for verification/OCSP and is not sent to clients.
- `ssl_crl` points to a certificate revocation list.
- `ssl_verify_depth` defaults to 1; set it to the depth of the PSP chain (Efí's chain has a leaf plus a root, so 3 is ample).

If you must share a hostname, the Efí pattern (`ssl_verify_client optional` at server level, `if ($ssl_client_verify != SUCCESS) return 403;` inside the hook location) works, but a dedicated host is less error-prone. Do not use `optional_no_ca` in production unless the application performs the full verification itself.

**Caddy.** Caddy's `tls` directive supports `client_auth` with modes `request`, `require`, `verify_if_given`, `require_and_verify`, and a `trust_pool` `[S19]`:

```caddyfile
pixhook.example.com {
    tls {
        protocols tls1.2 tls1.3
        client_auth {
            mode require_and_verify
            trust_pool file /etc/pixhist/psp-chain.pem
        }
    }
    reverse_proxy 127.0.0.1:8080
}
```

Caddy's standard distribution ships only the `leaf` client-certificate verifier; a custom verifier module is needed for checks such as revocation `[S19]`. If you need CRL/OCSP enforcement, either use nginx's `ssl_crl`, a Caddy verifier module, or enforce revocation in the app after the proxy verifies the chain `[INFERENCE]`.

**Pitfalls:**

- `ssl_verify_client optional` plus a path-specific `if` is easy to bypass if a new location is added; a dedicated host avoids this.
- Proxy-set identity headers must be overwritten, not appended. In nginx, `proxy_set_header X-Client-Verify ...` replaces any inbound value; in Caddy, use `header_up` to set/remove the header.
- Do not trust `X-Forwarded-For` for authentication; use it only for logging after a trusted proxy.
- Default proxy access logs include the full request URI, so `/v1/hooks/{ingest_token}/pix` would put the capability secret in the log. Use a redacted log format for that path (or disable access logging there) `[INFERENCE]`.
- Do not enable TLS 1.3 0-RTT for webhook POSTs `[S17]`.
- Efí's published nginx snippet contains `proxy_pass /webhook;`, which is not a valid upstream target; treat the snippet as illustrative and fix the upstream `[S6][INFERENCE]`.
- Inter's Node example uses `rejectUnauthorized: false` and then checks `req.client.authorized` `[S9]`. That can be secure if `authorized` is checked on every request, but `rejectUnauthorized: true` is the safer default; do not copy the sample verbatim `[INFERENCE]`.
- Rotate the pinned PSP chain before expiry; monitor the PSP's certificate page. Efí's current leaf is valid until 2033, but the root/key could be rotated earlier `[S7]`.

---

## 4. OWASP API Security Top 10 (2023) mapping

The current edition is the **OWASP API Security Top 10 – 2023** `[S16]`. The BCB manual explicitly requires Pix systems to prevent at least the risks in the latest OWASP Top Ten and OWASP API Security Top 10 `[S1 §6]`; the API Pix manual recommends the same `[S2 §3.2 item 2]`.

| Risk | pixhist exposure | Controls |
|---|---|---|
| **API1:2023 — Broken Object Level Authorization (BOLA)** | `/v1/pix/{id}` accepts a full `e2e_id` or a suffix ≥6 chars; `/v1/accounts/{id}`, `/v1/tokens/{id}`, `DELETE /v1/owner`. A missing owner filter would expose another owner's history. | Every query must be scoped by the owner resolved from the bearer token; never accept `owner_id` from the client; ingest tokens are bound to one account; suffix search must be within the owner; return `404` rather than confirming another owner's object; add a two-owner regression test. |
| **API2:2023 — Broken Authentication** | Bearer tokens (`phk_owner_`, `phk_read_`, `phk_ingest_`), the admin token, and the webhook path token. Token leakage via logs, URL paths, backups, or Android storage would be catastrophic. | CSPRNG tokens with ≥128 bits of entropy; store only SHA-256 hashes; constant-time comparison; strict `Authorization: Bearer` parsing; no query-string auth except the webhook capability path; rotate (`POST /v1/accounts/{id}/rotate-token`) and revoke; `last_used_at`; rate-limit auth failures; never log `Authorization` or path tokens. |
| **API3:2023 — Broken Object Property Level Authorization** | `raw` contains the original PSP payload; tokens must never be returned; ingest accepts many fields; mass assignment could let a client set `source`, `ingested_at`, `owner_id`, or `direction` inconsistently; filter values (`q`, dates, ids) could reach SQL. | Allow-list request fields and reject unknown fields per contract; only return `raw` on `GET /v1/pix/{id}` and `include_raw=1` exports; never return token hashes; validate `holder_document`; strip/escape control characters; do not let ingest set server-owned fields; use **parameterized SQL** for every filter and escape `LIKE` wildcards. |
| **API4:2023 — Unrestricted Resource Consumption** | Large webhook batches, 5 MB receipt PDFs, 1000-item canonical batches, unbounded exports, SQLite write contention, PDF parser CPU/memory. | Body-size limits (5 MB receipt; tighter JSON), item caps, `limit` ≤500, export streaming and size cap, per-token/per-IP rate limits, request timeouts, SQLite `busy_timeout`, WAL size monitoring, PDF parse timeout/memory limit, disk quota. Return `413`/`429`. |
| **API5:2023 — Broken Function Level Authorization** | Owner token vs read token vs ingest token; `POST /v1/owners` is open when `PIXHIST_ADMIN_TOKEN` is unset; `POST /v1/accounts`, token creation, and `DELETE /v1/owner` are owner-only; webhook path token must only ingest to its account. | Central authorization middleware with deny-by-default; explicit scope checks per route; admin token required for owner creation when publicly bound; ingest token cannot read; read token cannot write; reject webhook ingest for disconnected accounts; route inventory test. |
| **API6:2023 — Unrestricted Access to Sensitive Business Flows** | Account creation, token creation/rotation, owner deletion, bulk ingest, export. An attacker with a token could create many accounts/tokens or export everything. | Rate limits and quotas per owner; audit every token/owner/account mutation; require owner token for deletion; consider a confirmation header for `DELETE /v1/owner`; cap tokens per owner; monitor anomalous ingest/export volume. |
| **API7:2023 — Server Side Request Forgery (SSRF)** | Current design is push-only: the server does not fetch user-supplied URLs. Future Open Finance pulls, webhook test calls, or JWK fetching would introduce SSRF. Receipt PDFs may contain links; do not fetch them. | Keep push-only; if outbound fetch is added, allow-list schemes/hosts, block private/link-local IPs, re-resolve DNS and pin the IP, egress firewall, no redirects; never fetch URLs from receipts or `raw` payloads. |
| **API8:2023 — Security Misconfiguration** | Open `/v1/owners`, missing admin token, HTTP instead of HTTPS, permissive CORS, debug traces, world-readable DB/WAL, proxy trust header spoofing, default container user. | Fail closed on public bind without admin token; TLS/HSTS; no debug in production; DB/WAL/SHM `0600`, dir `0700`; bind app to loopback; strip proxy identity headers; disable CORS or restrict it; non-root process; systemd/container hardening; security headers. |
| **API9:2023 — Improper Inventory Management** | `/v1` endpoints, `openapi.json`, `/v1/agent`, `/healthz`, connectors, PSP webhook hosts, certificates, Android app versions. | OpenAPI as the single source of truth; version and deprecate endpoints; inventory all public hosts and certificates; document each connector's auth; no hidden debug routes; certificate/expiry inventory; changelog for Android/API compatibility. |
| **API10:2023 — Unsafe Consumption of APIs** | PSP webhook bodies, Open Finance transaction payloads, receipt PDFs, and `raw` are untrusted third-party data. A forged or malformed payload can create false history or exploit a parser. | Pin/verify PSP certs; HMAC/token for no-mTLS PSPs; schema validation; `e2e_id`/amount/time validation; holder-document check; idempotency/conflict detection; cap sizes; sandbox the PDF parser; never execute or fetch content; log rejects. |

Additional references: OWASP TLS Cheat Sheet for protocol/cipher guidance `[S17]`; the BCB manual also points to the CWE Top 25 `[S2 §3.2 item 2]`.

---

## 5. Encrypting the SQLite file at rest

### 5.1 Threat model and what encryption does not cover

- At-rest encryption protects against **offline theft** of the disk, a backup, a decommissioned machine, or a seized volume. It does **not** protect against a compromised running host, a root process, a malicious backup job, or an attacker who can read process memory; those can use the mounted key `[S27, "Threat model"]`.
- The protected set is not just `pixhist.db`: it includes `-wal`, `-shm`, rollback journals, temporary files, exported `format=sqlite` files, CSV/JSONL exports, and backups `[S22, "Database Encryption and Temporary Files"][contract]`.
- The contract promises `sqlite3 pixhist.db "select * from pix"` as a usable interface. **SQLCipher and SEE break that promise** because the standard `sqlite3` CLI cannot read the file without the key; filesystem encryption preserves it `[S22][S23][INFERENCE]`. This is a product decision to document, not hide.

### 5.2 Options

| Option | What it protects | Licensing | Operational notes |
|---|---|---|---|
| **LUKS2 / dm-crypt** (block device) | Everything on the volume, including SQLite, WAL, temp, and any export written there | OS/FOSS; no per-database licence | Strong default for a self-hosted server. Key unlocked at boot or manually; protect initramfs/TPM; back up the LUKS header; full-system compromise still exposes the mounted data `[S28]` |
| **fscrypt** (file/directory, ext4/F2FS/UBIFS/CephFS) | File contents and filenames in an encrypted directory; **not** all metadata (sizes, permissions, timestamps, xattrs) | OS/FOSS | Use v2 policies; keys in the kernel keyring; good for per-directory isolation; metadata leaks `[S27]` |
| **ZFS native encryption** | Dataset contents and metadata | OS/FOSS | Good if ZFS is already the storage; `encryption=aes-256-gcm` is the current default when `encryption=on`; it must be set at dataset creation and cannot be changed afterwards; key management via `zfs load-key` `[S37]` |
| **SQLCipher** (application-level, SQLite fork) | Entire database pages, WAL, rollback/statement journals (when temp store is disabled) | **Community: BSD-style, attribution required** in the app interface/materials; **Commercial: from US$999/application/year** (revenue < US$50M); Enterprise/FIPS available `[S20][S21]` | SQLCipher's documented design: AES-256-CBC per page, random IV per page, HMAC-SHA512 per page, PBKDF2-HMAC-SHA512 with 256,000 iterations by default `[S22]`. Set `PRAGMA key`; compile with `SQLITE_TEMP_STORE=2` / `--enable-tempstore=yes` so temp pages are not written in clear `[S22]`. Standard `sqlite3` cannot open it `[S22]` |
| **SQLite SEE** (SQLite Encryption Extension) | Entire database, including metadata; WAL/journal handling depends on the SQLite pager build | **Proprietary, perpetual source-code licence, US$2,000 one-time** (US$3,500 with 1 year support); compiled binaries only, no source redistribution; per team/enterprise terms `[S23][S24]` | AES-256-OFB recommended for new development (also AES-128-OFB, AES-128-CCM, AES-256-GCM, legacy RC4); `sqlite3_key_v3()` / `PRAGMA key`; activation key; standard `sqlite3` cannot open it `[S23]` |
| **Android FBE** (client side) | App sandbox and device storage | OS | The phone stores only tokens/cache, not the server DB; still exclude tokens from backups `[S38][S32]` |

### 5.3 Recommendation for pixhist

1. **Default:** run the server on a LUKS2-encrypted volume (or fscrypt-encrypted directory) and keep `pixhist.db`, `-wal`, `-shm`, exports and backups inside it. This preserves the documented `sqlite3` interface and protects the whole file set `[S28][S27][INFERENCE]`.
2. **Optional defense in depth:** offer a SQLCipher build for users who want the database file encrypted even when the host volume is not. Document that the `sqlite3` CLI, `pixhist log` reading the file, and `format=sqlite` exports need the key or produce plaintext `[S22][INFERENCE]`.
3. **Never claim "encrypted"** if the WAL, temp files, exports, or backups are plaintext. SQLCipher explicitly says transient files other than the main DB/WAL/journals are not encrypted unless file-based temp storage is disabled `[S22]`.
4. **Key management:** load the DB key from a root-owned `0600` file or systemd credential, not from the repo, shell history, or the database itself. Keep a copy of the key in the backup system's secret store, separate from the backups. Rotate with SQLCipher `PRAGMA rekey`/`VACUUM INTO` or LUKS key-slot rotation `[S22][S28][INFERENCE]`.
5. **Exports are plaintext by design.** `GET /v1/export?format=sqlite|csv|jsonl` writes readable PII; generate into a private temp dir with `0600`, stream with `Cache-Control: no-store`, and delete promptly `[contract][INFERENCE]`.
6. **Deletion is not shredding by default.** SQLite may leave deleted rows in free pages and in the WAL. If `DELETE /v1/owner` must be an erasure, enable `PRAGMA secure_delete=ON`, run `VACUUM`, checkpoint/truncate the WAL, and expire backups; verify in a test by searching the raw file for a known deleted value `[S39][INFERENCE]`.

---

## 6. Android client: token storage and library status

### 6.1 Store tokens with Android Keystore, not with Jetpack Security Crypto

- Generate an **AES-256-GCM** key in the `AndroidKeyStore` provider, non-exportable, with `KeyGenParameterSpec` (`PURPOSE_ENCRYPT | PURPOSE_DECRYPT`, `BLOCK_MODE_GCM`, `ENCRYPTION_PADDING_NONE`) `[S30]`.
- Keystore key material never enters the app process and can be bound to the TEE/StrongBox; StrongBox is optional and slower, appropriate only for high-assurance cases `[S30]`.
- Encrypt the token with AES-GCM, store the ciphertext and a random 12-byte IV in `DataStore`/`SharedPreferences`; never reuse an IV. Optionally require user authentication for key use (`setUserAuthenticationRequired(true)`) and invalidate on biometric enrollment changes `[S30][INFERENCE]`.
- **Jetpack Security Crypto is deprecated.** Release notes: `security-crypto:1.1.0-alpha07` (9/4/2025) and `1.1.0-beta01` (4/6/2025) "Deprecated all APIs in favour of existing platform APIs and direct use of Android Keystore"; `1.1.0` stable was released 30/7/2025 with the deprecation in place `[S31]`. `EncryptedSharedPreferences` and `EncryptedFile` should not be used for new code; migrate to direct Keystore + AES-GCM (or a maintained crypto library such as Tink, if the team prefers) `[S31][INFERENCE]`.

### 6.2 Backup and lifecycle

- Android Auto Backup is **on by default** and includes shared preferences, internal files, and databases (including SQLite files) `[S32]`. That would back up a token file unless excluded.
- Exclude the token file from both cloud backup and device-to-device transfer: `android:allowBackup="false"` for a high-security app, and/or `android:dataExtractionRules` (API 31+) plus the legacy `fullBackupContent` rules for API ≤30, with `<exclude domain="sharedpref" path="…"/>` / `<exclude domain="file" path="…"/>` `[S32]`.
- Keystore keys are not backed up `[S30][S32]`. A restored ciphertext without the original Keystore key is undecryptable; design for **re-authentication** after restore/reinstall rather than trying to migrate the ciphertext `[INFERENCE]`.
- Use the **read token** on the phone by default; keep the owner token for a deliberate, re-authenticated action. If the owner token must live on the phone, gate its use with biometrics and consider `FLAG_SECURE` on screens that display it `[INFERENCE]`.
- Do not put tokens in `BuildConfig`, `strings.xml`, logs, crash reports, or analytics. Disable `android:usesCleartextTraffic` (cleartext is off by default for targetSdk ≥28, but be explicit) and use a `network_security_config` that trusts only system CAs for the pixhist host `[S33]`.
- Certificate pinning is optional; if used, pin the SPKI with a backup pin and an operational rotation plan, because Let's Encrypt renewals change the leaf certificate `[S17][INFERENCE]`. For most self-hosted deployments, standard CA validation + TLS 1.2+ is the better trade-off.

Pseudocode:

```kotlin
val keyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
if (!keyStore.containsAlias("pixhist_token_key")) {
    val kpg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
    kpg.init(
        KeyGenParameterSpec.Builder(
            "pixhist_token_key",
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build()
    )
    kpg.generateKey()
}

fun seal(plain: ByteArray): Pair<ByteArray, ByteArray> {
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.ENCRYPT_MODE, keyStore.getKey("pixhist_token_key", null))
    return cipher.iv to cipher.doFinal(plain)
}

fun open(iv: ByteArray, ciphertext: ByteArray): ByteArray {
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    cipher.init(Cipher.DECRYPT_MODE, keyStore.getKey("pixhist_token_key", null),
                GCMParameterSpec(128, iv))
    return cipher.doFinal(ciphertext)
}
```

---

## 7. Secure backup of the single-file database

### 7.1 Consistent snapshot, not a bare `cp`

- SQLite documents the **online backup API** as the safe way to copy a live database; it produces a consistent snapshot and allows writers to continue `[S25]`.
- **`VACUUM INTO 'backup.db'`** makes a vacuumed copy of a live database into a separate file `[S26]`. **`sqlite3_rsync`** copies a live database to/from a remote system over SSH `[S25]`.
- Do not copy only `pixhist.db` while WAL mode is active; the `-wal` file is part of the committed state until checkpointed. Either use the backup API/`VACUUM INTO`, or stop the service and run `PRAGMA wal_checkpoint(TRUNCATE)` before copying `[S25][S26][S40][INFERENCE]`.
- After the snapshot, run `PRAGMA integrity_check` on the copy and compare a hash before storing it `[S39][INFERENCE]`.

Example:

```bash
# consistent snapshot while the service runs
sqlite3 /var/lib/pixhist/pixhist.db ".backup '/fast/backup/pixhist-$(date +%F).db'"
# or
sqlite3 /var/lib/pixhist/pixhist.db "VACUUM INTO '/fast/backup/pixhist-$(date +%F).db'"
sqlite3 /fast/backup/pixhist-$(date +%F).db "PRAGMA integrity_check;"
```

### 7.2 Encrypt, separate keys, test restore

- Encrypt backups with a client-side tool: **restic** encrypts all repository data with AES-256-CTR and authenticates it with Poly1305-AES `[S29]`; borg/age are equivalent options `[INFERENCE]`. Do not rely on the storage provider's server-side encryption alone.
- Keep the backup key/passphrase **separate** from the backup medium (password manager, offline paper, KMS). Losing it loses the backup; leaking it with the backup defeats the encryption `[INFERENCE]`.
- If the database is SQLCipher/SEE-encrypted, back up the encrypted file and the DB key separately; a backup without the key is useless `[S22][S23]`.
- Continuous replication (**Litestream** to S3-compatible storage) can reduce RPO, but verify that the destination and its credentials are encrypted and access-controlled; it is not a substitute for tested restore `[S34][INFERENCE]`.
- **Restore drills:** restore to a scratch host, open the DB, run `PRAGMA integrity_check`, query a known owner/entry, then destroy the scratch copy. A backup that has never been restored is a hypothesis `[INFERENCE]`.
- **Retention and deletion:** define retention (for example 7 daily, 4 weekly, 12 monthly). `DELETE /v1/owner` erases the live owner, but backups retain the data until their retention expires; document this and, where required, support crypto-shredding by destroying the backup key or expiring the relevant snapshots `[contract][INFERENCE]`. Coordinate the exact LGPD erasure position with the LGPD lane.
- **3-2-1:** three copies, two media, one offsite; monitor backup job failures and disk space `[INFERENCE]`.

---

## 8. What I could not confirm from a primary source

1. **Formal status of the "Documento Interno" label** on the v6.01 PDF. It is published on `bcb.gov.br` and is the latest dated volume, but the cover says "Documento Interno"; I could not find a public normative act that says "v3.7 is revoked and v6.01 is the only applicable text". Treat v6.01 as current and cite v3.7 only as history.
2. **Whether any PSP accepts a webhook with no mTLS and no token at all.** Sicoob's current page says additional security (IP whitelist or mTLS) is available "se o integrador necessitar" `[S11]`, which implies the default may be neither; the same page's BCB-derived text says webhooks use mTLS. I could not resolve this contradiction from the page. Confirm with Sicoob support before relying on it.
3. **Sicoob's webhook client CA, certificate subject, and revocation method.** The page does not publish them; mTLS is configured by Sicoob support `[S11]`. The API certificate rules (ICP-Brasil A1, clientAuth EKU) are documented `[S12]`, but the webhook mTLS material is not.
4. **Inter's exact client-certificate subject/CA and whether it ever offers a no-mTLS mode.** The docs say to validate with `ca.crt` and show `req.client.authorized`, but do not publish the CA subject or a no-mTLS option `[S8][S9]`. The firewall IP list is published `[S8]`.
5. **Efí's "HMAC na URL" algorithm.** The docs describe "uma identificação própria (hash/HMAC)" appended as a query parameter and validated as the origin `[S6]`. That is a static shared secret/capability value, not an HMAC computed over the payload; I found no algorithm, canonicalization, or timestamp definition. Treat it as a URL secret, not as a signature.
6. **A BCB-defined webhook payload signature.** I found no signature field/header in the OpenAPI file, and the manual's webhook security is the mTLS channel `[S2 §3.1 item 9][S4]`. I did not find a BCB HMAC/JWS requirement for the webhook body. If one exists in a newer API Pix release, it is not in the 2.10.0/2.11.0-rc1 material I read.
7. **SQLite SEE's exact WAL/journal/temp-file behavior.** The SEE documentation says the whole database, including metadata, is encrypted and describes the algorithm variants, but I did not find an explicit statement that every WAL/journal/temp file is encrypted in all builds `[S23]`. Test before claiming it.
8. **SQLCipher commercial pricing/terms over time.** The US$999/application/year figure and the <US$50M revenue condition are from the current page `[S21]`; confirm at purchase. The Community Edition's BSD-style attribution requirements are clear `[S20]`.
9. **Litestream's encryption-at-rest guarantees.** I did not verify whether Litestream encrypts replicas client-side; assume it does not and encrypt the destination or use an encrypted bucket `[S34][INFERENCE]`.
10. **Android behavior on every OEM for `allowBackup="false"`.** Google documents that on Android 12+ some manufacturers may still allow device-to-device transfer even when cloud backup is disabled `[S32]`; test the target devices and use `dataExtractionRules` as well.
11. **The exact LGPD retention/erasure obligations for backups and audit logs.** That is the LGPD lane's scope; this report only flags the backup-retention interaction.

---

## 9. Sources

All URLs accessed 2026-12-07. `[S#]` markers above refer to this table.

| ID | Source |
|---|---|
| S1 | Banco Central do Brasil, **Manual de Segurança do SFN — Volume II: Segurança do Pix — Versão 6.01**, 9/11/2026. https://www.bcb.gov.br/content/estabilidadefinanceira/cedsfn/Manual%20de%20Seguran%C3%A7a%20do%20SFN%20-%20Vol.II%20-%20v6.01.pdf |
| S2 | Banco Central do Brasil, **Manual de Padrões para Iniciação do Pix — Versão 2.10.0** (security section §3.1; webhook §6.5.4). https://www.bcb.gov.br/content/estabilidadefinanceira/pix/Regulamento_Pix/II_ManualdePadroesparaIniciacaodoPix.pdf |
| S3 | Banco Central do Brasil, **bacen/pix-api** repository README (security is out of scope of the OpenAPI repo; points to the manuals). https://github.com/bacen/pix-api |
| S4 | Banco Central do Brasil, **API Pix OpenAPI 3.0** (`openapi.yaml`, release 2.11.0-rc1; OAuth2 clientCredentials; webhook paths/scopes). https://raw.githubusercontent.com/bacen/pix-api/master/openapi.yaml |
| S5 | Banco Central do Brasil, **Comunicado nº 45.351, de 8/6/2026** (publication of Manual de Segurança do SFN v6.00). https://www.bcb.gov.br/estabilidadefinanceira/exibenormativo?tipo=Comunicado&numero=45351 |
| S6 | Efí, **Webhooks — API Pix** (mTLS mandatory; TLS 1.2; certificate chain URLs; nginx/Apache/Node examples; IP and HMAC-in-URL extra layers). https://dev.efipay.com.br/docs/api-pix/webhooks |
| S7 | Efí, **production webhook certificate chain** (observed: leaf `CN=webhook.efipay.com.br`, issuer/root `CN=Efi Pay Root CA`, valid 2023-05-25 → 2033-05-22). https://certificados.efipay.com.br/webhooks/certificate-chain-prod.crt |
| S8 | Inter, **Como configurar um webhook?** (TLS 1.2 minimum; `ca.crt` from Internet Banking → "Certificado Webhook"; HTTPS; callback IP list). https://developers.inter.co/docs/webhooks/como-config-webhooks |
| S9 | Inter, **Criando um servidor para receber os callbacks** (Node `requestCert`, `ca.crt`, `req.client.authorized`). https://developers.inter.co/docs/webhooks/callback-webhook |
| S10 | Inter, **Servidor Webhook Java** (reference server repository). https://developers.inter.co/docs/webhooks/servidor-webhook-dedicado-java |
| S11 | Sicoob, **API Pix** documentation (webhook `PUT /webhook/{chave}`; `/pix` suffix; IP whitelist or mTLS on request; BCB security text; rate limit 5/s). https://developers.sicoob.com.br/portal/documentacao?slugItem=apis&slugSubItem=pix |
| S12 | Sicoob, **Certificado digital** (ICP-Brasil A1 e-CPF/e-CNPJ; Client Authentication EKU 1.3.6.1.5.5.7.3.2; public key registration; private key never shared). https://developers.sicoob.com.br/portal/documentacao?slugItem=seguranca&slugSubItem=certificado-digital |
| S13 | Asaas, **Introduction — Webhooks** (`asaas-access-token`; at-least-once delivery; retries; 14-day retention). https://docs.asaas.com/docs/about-webhooks |
| S14 | Asaas, **Official Asaas IPs** (production IPs `52.67.12.206`, `18.230.8.159`, `54.94.136.112`, `54.94.183.101`). https://docs.asaas.com/docs/official-asaas-ips |
| S15 | Mercado Pago, **Webhooks** (`x-signature` HMAC-SHA256; manifest `id:[data.id_url];request-id:[x-request-id_header];ts:[ts_header];`; timestamp tolerance; QR Code exception). https://www.mercadopago.com.br/developers/en/docs/checkout-api-payments/additional-content/your-integrations/notifications/webhooks |
| S16 | OWASP, **API Security Top 10 — 2023** (API1:2023 … API10:2023). https://owasp.org/API-Security/editions/2023/en/0x11-t10 |
| S17 | OWASP, **Transport Layer Security Cheat Sheet** (TLS 1.3 default/1.2 compatibility; AEAD/forward secrecy; disable 0-RTT; mTLS; HSTS; pinning). https://cheatsheetseries.owasp.org/cheatsheets/Transport_Layer_Security_Cheat_Sheet.html |
| S18 | nginx, **ngx_http_ssl_module** (`ssl_protocols`, `ssl_ciphers`, `ssl_client_certificate`, `ssl_trusted_certificate`, `ssl_verify_client`, `ssl_verify_depth`, `ssl_crl`, `$ssl_client_verify`). https://nginx.org/en/docs/http/ngx_http_ssl_module.html |
| S19 | Caddy, **tls (Caddyfile directive)** (TLS 1.2/1.3 defaults; `client_auth` modes; `trust_pool`; standard `leaf` verifier). https://caddyserver.com/docs/caddyfile/directives/tls |
| S20 | Zetetic, **SQLCipher License** (Community BSD-style attribution; Commercial; Trial; Enterprise/FIPS). https://www.zetetic.net/sqlcipher/license/ |
| S21 | Zetetic, **SQLCipher Commercial Edition** (from US$999/application/year; <US$50M revenue; Enterprise). https://www.zetetic.net/sqlcipher/commercial/ |
| S22 | Zetetic, **SQLCipher Design** (AES-256-CBC, per-page IV, HMAC-SHA512, PBKDF2-HMAC-SHA512 256,000 iterations; WAL/journal encryption; temp-store caveat). https://www.zetetic.net/sqlcipher/design/ |
| S23 | SQLite, **SQLite Encryption Extension: Documentation** (AES-256-OFB recommended; licence terms; API; CLI). https://www.sqlite.org/see/doc/trunk/www/readme.wiki |
| S24 | SQLite, **SEE purchase** (US$2,000 one-time source licence; US$3,500 with 1 year support; perpetual, compiled binaries only). https://www.sqlite.org/purchase/see |
| S25 | SQLite, **Backup API** (online backup API; consistent snapshot; `VACUUM INTO`; `sqlite3_rsync`). https://www.sqlite.org/backup.html |
| S26 | SQLite, **VACUUM INTO** (vacuumed copy of a live database). https://www.sqlite.org/lang_vacuum.html#vacuuminto |
| S27 | Linux kernel, **Filesystem-level encryption (fscrypt)** (threat model; metadata leakage; v2 policies; AES-256-XTS). https://docs.kernel.org/filesystems/fscrypt.html |
| S28 | cryptsetup, **Frequently Asked Questions** (LUKS1/LUKS2, dm-crypt, header backup, security model). https://gitlab.com/cryptsetup/cryptsetup/-/wikis/FrequentlyAskedQuestions |
| S29 | restic, **Design** (AES-256-CTR + Poly1305-AES; encrypted repository). https://github.com/restic/restic/blob/master/doc/design.rst |
| S30 | Android Developers, **Android Keystore system** (non-exportable keys; TEE/StrongBox; key use authorizations; `KeyGenParameterSpec`). https://developer.android.com/privacy-and-security/keystore |
| S31 | Android Developers, **Jetpack Security release notes** (`security-crypto` 1.1.0 stable 30/7/2025; all APIs deprecated in 1.1.0-alpha07/beta01 in favour of platform APIs and direct Keystore). https://developer.android.com/jetpack/androidx/releases/security |
| S32 | Android Developers, **Auto Backup for Apps** (default on; shared prefs/files/databases; `allowBackup`; `dataExtractionRules`; Android 12+ OEM caveat). https://developer.android.com/identity/data/autobackup |
| S33 | Android Developers, **Network Security Configuration** (cleartext off by default for API ≥28; custom trust anchors; pinning; CT/ECH on newer API levels). https://developer.android.com/privacy-and-security/security-config |
| S34 | Litestream, **How-To Guides** (continuous replication to object storage). https://litestream.io/guides/ |
| S35 | Efí, **Credenciais, Certificado e Autorização** (`.p12` per environment; max 5 per environment; one certificate can serve multiple applications). https://dev.efipay.com.br/docs/api-pix/credenciais |
| S36 | Inter, **Portal do desenvolvedor Inter Empresas** (integration creation and "Ative as chaves e certificado"). https://developers.inter.co/ |
| S37 | OpenZFS, **zfsprops(7)** (`encryption` property; `encryption=on` defaults to `aes-256-gcm`; set at dataset creation; cannot be changed afterwards). https://openzfs.github.io/openzfs-docs/man/master/7/zfsprops.7.html |
| S38 | Android Open Source Project, **File-based encryption**. https://source.android.com/docs/security/features/encryption/file-based |
| S39 | SQLite, **PRAGMA** (`integrity_check`, `wal_checkpoint`). https://www.sqlite.org/pragma.html |
| S40 | SQLite, **Write-Ahead Logging** (WAL file, checkpointing). https://www.sqlite.org/wal.html |


---

## 10. Implications for pixhist

### 10.1 What the product must do, must not do, and should document

**Must do**

- Fail closed on public exposure: require `PIXHIST_ADMIN_TOKEN` (or bind owner creation to loopback) before `POST /v1/owners` is reachable; otherwise the first internet caller can claim the instance `[contract][INFERENCE]`.
- Enforce the token scopes and owner scoping on every route; the ingest token is write-only to exactly one account; the read token is GET-only; the owner token is the only one that can create/delete/rotate `[contract]`.
- Terminate TLS 1.2+ (prefer 1.3) with AEAD/forward-secret suites and HSTS; serve no plaintext HTTP on the public host `[S1 §2][S17]`.
- Require mTLS on the PSP webhook host: dedicated hostname, pinned PSP CA/chain, `ssl_verify_client on` (nginx) or `require_and_verify` (Caddy), reject no-cert requests, bind pixhist to loopback, and strip client-supplied identity headers `[S6][S8][S18][S19]`.
- Bind the webhook path secret to one account and one PSP; rotate on suspicion; reject disconnected accounts; never log the token or the full URL `[contract][INFERENCE]`.
- Cap body/item sizes and rate-limit every token/IP; sandbox the receipt PDF parser; return 413/429 quickly `[S1 §6][INFERENCE]`.
- Keep the DB, WAL, SHM, exports, and backups private (`0600`/`0700`); encrypt backups; test restore; define retention and deletion `[S25][S29][INFERENCE]`.
- On Android, wrap tokens with a non-exportable Keystore AES-GCM key, exclude them from backup, and do not use the deprecated Jetpack Security Crypto APIs `[S30][S31][S32]`.

**Must not do**

- Do not describe pixhist as a Pix participant or say it can register a BCB API Pix webhook directly with the BCB. It registers with its PSP; the PSP sends the callbacks `[S2 §6.5.4][INFERENCE]`.
- Do not rely on an IP allowlist or URL secret as the sole webhook authentication; use mTLS where the PSP supports it, and HMAC/token where it does. Where a PSP offers only an IP allowlist (for example Sicoob's optional mode), combine it with the per-account path secret and treat it as weaker than mTLS `[S6][S11][S13][S15]`.
- Do not copy Inter's `rejectUnauthorized: false` sample without checking `req.client.authorized`, and do not copy Efí's `proxy_pass /webhook;` literally `[S6][S9][INFERENCE]`.
- Do not store tokens, `Authorization` headers, webhook path secrets, or full `raw` payloads in logs `[INFERENCE]`.
- Do not copy a live `pixhist.db` without the backup API/`VACUUM INTO` while WAL is active `[S25][S26]`.
- Do not claim the database is encrypted if WAL, temp files, exports, or backups are plaintext `[S22]`.
- Do not use `EncryptedSharedPreferences`/`EncryptedFile` for new Android code `[S31]`.

**Should document**

- The trust model: pixhist is a user receiver; PSPs authenticate webhooks by mTLS (Efí/Inter), IP allowlist (Sicoob optional), token header (Asaas), or HMAC (Mercado Pago).
- The connector-specific setup: Efí chain download and pinning; Inter `ca.crt`; Sicoob support-configured mTLS/IP whitelist; Asaas `asaas-access-token`; Mercado Pago `x-signature`.
- The at-rest encryption choice and its trade-off with the `sqlite3` CLI/`format=sqlite` export.
- Backup/restore, retention, and owner-deletion propagation.
- Token lifecycle (shown once, hashed at rest, rotate, revoke) and the Android Keystore storage model.
- Incident response: what to do if a webhook secret or PSP certificate is compromised; how to rotate; how to invalidate tokens.

### 10.2 Prioritized control list

#### MUST — before any internet exposure

| # | Control | Why | Acceptance check |
|---|---|---|---|
| M1 | Require `PIXHIST_ADMIN_TOKEN` when bound to a non-loopback interface; otherwise refuse to start or keep `POST /v1/owners` local-only. | The contract makes owner creation open when the env var is unset; an exposed instance can be claimed `[contract]`. | Start without the token on `0.0.0.0` → startup error or owner creation returns `401/403`; with the token → `201` only with the correct bearer. |
| M2 | TLS 1.2+ (prefer 1.3), AEAD/forward-secret suites, HSTS, no plaintext API. | BCB minimum and OWASP baseline `[S1 §2][S17]`. | `testssl.sh`/SSL Labs: no TLS 1.0/1.1, no CBC/RSA-key-exchange; `curl http://` fails or redirects only for non-API. |
| M3 | Dedicated webhook host with mTLS `require_and_verify` against the pinned PSP chain; reject no-cert; app on loopback; proxy identity header stripped/overwritten. | Webhook mTLS is the BCB/PSP authentication `[S2 §3.1 item 9][S6][S8]`. | `curl` without a client cert → 403/handshake failure; with the PSP chain → 200; direct app port from outside → refused. |
| M4 | Bind `phk_ingest_…` to one account and one PSP; constant-time lookup; reject disconnected; rotate; redact logs. | The path token is a capability URL; a valid PSP cert for the wrong PSP must not write `[contract][INFERENCE]`. | Efí cert + Inter account → reject; rotated token → old 401; access log contains no `phk_`. |
| M5 | Owner scoping and scope checks on every route (BOLA/BFLA). | API1/API5: object and function level authorization `[S16]`. | Two-owner test: read token A cannot see B's entries/accounts/tokens; ingest token cannot GET; read token cannot POST. |
| M6 | Body/item limits, rate limits, timeouts, PDF sandbox, SQLite `busy_timeout`. | API4 resource consumption `[S16]`. | 6 MB receipt → 413; 1001-item batch → 413/400; burst → 429; PDF parser has CPU/memory cap. |
| M7 | DB/WAL/SHM/export/backup permissions; encrypted backups; tested restore. | Data at rest and backup confidentiality `[S25][S29]`. | `stat -c %a` = 600/700; restore drill opens and passes `PRAGMA integrity_check`; backup repo is encrypted. |
| M8 | Android: Keystore AES-GCM token wrapping; no Jetpack Security Crypto; exclude tokens from backup; cleartext off. | Token theft and backup leakage `[S30][S31][S32][S33]`. | Keystore key non-exportable; token file absent from backup rules; `EncryptedSharedPreferences` not referenced. |
| M9 | Secrets management: no secrets in repo/images/logs; env file `0600` or systemd credentials; rotate. | API2/API8 `[S16]`. | `git grep`/image scan finds no token; env file mode 600; rotation works. |
| M10 | Dependency and base-image updates; vulnerability scan; debug off. | API8/API9 `[S16]`. | CI runs audit/scan; no `debug=true`, stack traces, or sample data in prod. |

#### SHOULD — next hardening wave

| # | Control | Why |
|---|---|---|
| SH1 | Encrypt the DB volume with LUKS2/fscrypt (default), or offer SQLCipher as an option; document the `sqlite3` trade-off. | Defense in depth for stolen disks/backups `[S27][S28][S22]`. |
| SH2 | Audit log (UTC, ≥1 year, redacted) for auth failures, token/owner/account mutations, webhook rejects, exports. | BCB API audit expectation and incident response `[S1 §7][S2 §3.1 item 7]`. |
| SH3 | Certificate lifecycle: expiry/revocation monitoring, CRL/OCSP where available, pinned-chain rotation plan. | mTLS trust anchors expire/rotate `[S1 §5.6][S18][S19]`. |
| SH4 | HMAC/token verification for no-mTLS PSPs: constant-time compare, timestamp tolerance, IP allowlist as secondary. | Asaas/Mercado Pago/Sicoob patterns `[S11][S13][S15]`. |
| SH5 | CSV formula-injection mitigation and output escaping; `Content-Type`/`nosniff`/`Cache-Control: no-store`. | Exports contain counterparty-controlled strings `[INFERENCE]`. |
| SH6 | systemd/container hardening: non-root, read-only root, `NoNewPrivileges`, `PrivateTmp`, `ProtectSystem=strict`, egress firewall. | API8 and host compromise reduction `[INFERENCE]`. |
| SH7 | PII minimization and raw retention policy; owner deletion propagates to backups; `secure_delete`/`VACUUM`; export audit. | LGPD and data minimization `[S1 §6][S39]`. |
| SH8 | Webhook replay/idempotency tests (duplicate, conflict, refund, disconnected account) and fast 200 + queue. | API6/API10 `[S16][contract]`. |
| SH9 | CORS deny-by-default; Host/`PIXHIST_PUBLIC_URL` validation; security headers. | API8 `[S16]`. |
| SH10 | Android biometric gate for the owner token; optional Play Integrity; pinning decision documented. | Token theft on a lost/unlocked phone `[S30][S33]`. |

#### LATER — when the deployment grows

| # | Control | Why |
|---|---|---|
| L1 | HSM/KMS-backed DB key; per-owner crypto-shredding. | Stronger key custody and deletion `[S1 §1.1(c)][INFERENCE]`. |
| L2 | Open Finance outbound mTLS/OAuth2 and SSRF controls (if pixhist starts pulling instead of receiving pushes). | API7/API10 `[S16]`. |
| L3 | External penetration test, threat model, SOC/monitoring, incident-response drills. | BCB participant expectations `[S1 §1.1(d)-(e)]`. |
| L4 | SQLCipher Commercial/FIPS or SEE if a compliance regime requires it. | Vendored encryption assurance `[S21][S24]`. |
| L5 | StrongBox, hardware attestation, app tamper detection, certificate pinning with rotation. | High-assurance mobile deployments `[S30]`. |
| L6 | Formal LGPD DPIA, retention schedule, and backup-erasure procedure. | Legal/privacy compliance; coordinate with the LGPD lane. |

---

*End of report. The prioritized control list above is the acceptance deliverable; the sources table is intentionally before it so the report ends with the controls.*
