#!/usr/bin/env bun
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";

const USAGE = `Usage: bun scripts/poll-pix.ts [options]

Poll received Pix with the account holder's own Banco Central API Pix 2.10.0
credentials and post each page as {"pix":[...]} to DREX.

Required options (or the corresponding environment variable):
  --base-url URL          API base; the script requests URL + /pix
                          [DREX_POLL_BASE_URL]
  --token-url URL         OAuth2 client-credentials token endpoint
                          [DREX_POLL_TOKEN_URL]
  --client-id ID          OAuth2 client id [DREX_POLL_CLIENT_ID]

Required secret environment variables (never command-line flags):
  DREX_POLL_CLIENT_SECRET       OAuth2 client secret; omit for certificate-only
                                client-credentials flows
  DREX_POLL_CLIENT_SECRET_FILE  File containing the secret, instead of the above
  DREX_POLL_WEBHOOK_URL         DREX callback URL, with or without the /pix suffix
  DREX_POLL_WEBHOOK_URL_FILE    File containing the callback URL

Window and delivery options:
  --from RFC3339          First window start; otherwise read the state file
                          [DREX_POLL_FROM]
  --to RFC3339            Window end (default: now) [DREX_POLL_TO]
  --state PATH            JSON state file {"end":"RFC3339"}
                          [DREX_POLL_STATE_FILE]
  --window-hours N        Maximum request window in hours (default: 24)
                          [DREX_POLL_WINDOW_HOURS]
  --overlap-minutes N     Start this many minutes before the stored end
                          (default: 10) [DREX_POLL_OVERLAP_MINUTES]
  --page-size N           Items per page, 1..1000 (default: 100)
                          [DREX_POLL_PAGE_SIZE]
  --max-pages N           Safety cap per window (default: 10000)
                          [DREX_POLL_MAX_PAGES]
  --dry-run               Fetch and count pages; do not POST or advance state

OAuth2, transport and retry options:
  --scope SCOPES          Space-separated scopes (default: pix.read; empty omits)
                          [DREX_POLL_SCOPE]
  --token-auth MODE       Client authentication: basic, body or none
                          (default: basic with a secret, none without one)
                          [DREX_POLL_TOKEN_AUTH]
  --pix-path PATH         Path appended to the API base (default: /pix)
                          [DREX_POLL_PIX_PATH]
  --cert PATH             PEM client certificate [DREX_POLL_CERT_FILE]
  --key PATH              PEM client private key [DREX_POLL_KEY_FILE]
  --ca PATH               PEM CA certificate or chain [DREX_POLL_CA_FILE]
  --retries N             Retries for 429/5xx and network errors (default: 4)
                          [DREX_POLL_RETRIES]
  --backoff-ms N          Initial exponential backoff (default: 500)
                          [DREX_POLL_BACKOFF_MS]
  --max-retry-after N     Maximum Retry-After wait in seconds (default: 300)
                          [DREX_POLL_MAX_RETRY_AFTER]
  --help                  Print this help

Extra header/query values are JSON objects and come only from environment
variables or files, because they can contain application keys:
  DREX_POLL_HEADERS       Headers for token and API requests
  DREX_POLL_QUERY         Extra query parameters for GET /pix only
  DREX_POLL_TOKEN_HEADERS Override headers for the token request only
  DREX_POLL_TOKEN_QUERY   Extra query parameters for the token request only
Append _FILE to any of those names to read the JSON object from a file instead.
DREX_POLL_TOKEN_HEADERS={} selects no extra headers for the token request.

The state advances atomically after all pages in a window receive a DREX 2xx
response. Re-delivery is safe: DREX reports duplicate entries. Normal output is
one line per window and never includes credentials, access tokens or callback
URLs.

Exit codes: 0 = clean; 1 = configuration, bank or delivery failure; 2 = all
windows completed but DREX rejected at least one item (state still advances).`;

const VALUE_FLAGS: Record<string, true> = {
  "--base-url": true, "--token-url": true, "--client-id": true, "--from": true, "--to": true,
  "--state": true, "--window-hours": true, "--overlap-minutes": true, "--page-size": true,
  "--max-pages": true, "--scope": true, "--token-auth": true, "--pix-path": true, "--cert": true, "--key": true,
  "--ca": true, "--retries": true, "--backoff-ms": true, "--max-retry-after": true,
};

class PollError extends Error {}

type JsonObject = Record<string, unknown>;
type StringMap = Record<string, string>;
interface TlsOptions { cert?: string; key?: string; ca?: string }
interface Token { value: string; expiresAt: number }
interface IngestCounts { created: number; duplicate: number; rejected: number }
interface WindowResult extends IngestCounts { pages: number; pix: number }

function flags(argv: string[]): { values: Map<string, string>; dryRun: boolean } {
  const values = new Map<string, string>();
  let dryRun = false;
  for (let index = 0; index < argv.length; index++) {
    const argument = argv[index]!;
    if (argument === "--dry-run") {
      if (dryRun) throw new PollError("--dry-run was given more than once");
      dryRun = true;
      continue;
    }
    if (argument === "--client-secret" || argument.startsWith("--client-secret=")
      || argument === "--webhook-url" || argument.startsWith("--webhook-url=")) {
      throw new PollError(`${argument.split("=", 1)[0]} is not accepted: secrets and callback URLs must come from environment variables or files`);
    }
    const equals = argument.indexOf("=");
    const flag = equals < 0 ? argument : argument.slice(0, equals);
    if (!VALUE_FLAGS[flag]) throw new PollError(`unknown option: ${flag}`);
    if (values.has(flag)) throw new PollError(`${flag} was given more than once`);
    let value = equals < 0 ? undefined : argument.slice(equals + 1);
    if (value === undefined) {
      value = argv[++index];
      if (value === undefined || value.startsWith("--")) throw new PollError(`${flag} requires a value`);
    }
    values.set(flag, value);
  }
  return { values, dryRun };
}

function setting(values: Map<string, string>, flag: string, environment: string): string | undefined {
  return values.get(flag) ?? process.env[environment];
}

function requiredSetting(values: Map<string, string>, flag: string, environment: string): string {
  const value = setting(values, flag, environment);
  if (!value) throw new PollError(`${flag} or ${environment} is required`);
  return value;
}

function numberSetting(value: string | undefined, fallback: number, label: string, minimum: number, maximum: number, integer = true): number {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || (integer && !Number.isInteger(parsed)) || parsed < minimum || parsed > maximum) {
    throw new PollError(`${label} must be ${integer ? "an integer" : "a number"} between ${minimum} and ${maximum}`);
  }
  return parsed;
}

function instant(value: string, label: string): number {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) {
    throw new PollError(`${label} must be an RFC 3339 timestamp with an explicit timezone`);
  }
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) throw new PollError(`${label} is not a valid timestamp`);
  return parsed;
}

function formatInstant(value: number): string {
  return new Date(value).toISOString();
}

function httpUrl(value: string, label: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new PollError(`${label} must be a valid HTTP(S) URL without user information`);
  }
  if ((url.protocol !== "http:" && url.protocol !== "https:") || url.username || url.password) {
    throw new PollError(`${label} must be a valid HTTP(S) URL without user information`);
  }
  const hostname = url.hostname;
  const loopback = hostname === "localhost" || hostname === "::1" || hostname === "[::1]"
    || /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(hostname);
  if (url.protocol === "http:" && !loopback) throw new PollError(`${label} must use https:// unless the host is loopback`);
  return url;
}

function callbackUrl(value: string): string {
  const url = httpUrl(value, "DREX_POLL_WEBHOOK_URL");
  if (url.search || url.hash) throw new PollError("DREX_POLL_WEBHOOK_URL cannot contain a query or fragment");
  const path = url.pathname.replace(/\/+$/, "");
  url.pathname = path.endsWith("/pix") ? path : `${path}/pix`;
  return url.toString();
}

async function readEnvironmentFile(name: string): Promise<string> {
  try {
    return await readFile(name, "utf8");
  } catch {
    throw new PollError(`cannot read ${name}`);
  }
}

async function secretSetting(name: string): Promise<string | undefined> {
  const inline = process.env[name];
  const file = process.env[`${name}_FILE`];
  if (inline !== undefined && file !== undefined) throw new PollError(`use only one of ${name} and ${name}_FILE`);
  if (inline !== undefined) return inline || undefined;
  if (file !== undefined) return (await readEnvironmentFile(file)).replace(/\r?\n$/, "") || undefined;
  return undefined;
}

async function stringMap(name: string): Promise<StringMap | undefined> {
  const inline = process.env[name];
  const file = process.env[`${name}_FILE`];
  if (inline !== undefined && file !== undefined) throw new PollError(`use only one of ${name} and ${name}_FILE`);
  if (inline === undefined && file === undefined) return undefined;
  const source = inline ?? await readEnvironmentFile(file!);
  let parsed: unknown;
  try {
    parsed = JSON.parse(source);
  } catch {
    throw new PollError(`${name} must contain a JSON object`);
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new PollError(`${name} must contain a JSON object`);
  const output: StringMap = {};
  for (const [key, value] of Object.entries(parsed)) {
    if (!key || !["string", "number", "boolean"].includes(typeof value)) {
      throw new PollError(`${name} values must be strings, numbers or booleans`);
    }
    output[key] = String(value);
  }
  return output;
}

function headers(values: StringMap, label: string): Headers {
  const output = new Headers();
  for (const [name, value] of Object.entries(values)) {
    const lower = name.toLowerCase();
    if (lower === "authorization" || lower === "content-length" || lower === "host" || lower === "content-type") {
      throw new PollError(`${label} cannot override ${lower}`);
    }
    try {
      output.set(name, value);
    } catch {
      throw new PollError(`${label} contains an invalid HTTP header`);
    }
  }
  return output;
}

async function tlsOptions(certPath?: string, keyPath?: string, caPath?: string): Promise<TlsOptions | undefined> {
  if (!certPath && !keyPath && !caPath) return undefined;
  if (!certPath !== !keyPath) throw new PollError("--cert and --key must be provided together");
  async function contents(path: string, label: string): Promise<string> {
    try {
      return await readFile(path, "utf8");
    } catch {
      throw new PollError(`cannot read ${label}`);
    }
  }
  return {
    ...(certPath && keyPath ? { cert: await contents(certPath, "client certificate"), key: await contents(keyPath, "client private key") } : {}),
    ...(caPath ? { ca: await contents(caPath, "CA file") } : {}),
  };
}

function retryDelay(response: Response, attempt: number, initial: number, maximum: number, label: string): number {
  const value = response.headers.get("retry-after");
  if (value !== null) {
    let seconds = Number(value);
    if (!Number.isFinite(seconds) || seconds < 0) {
      const date = Date.parse(value);
      seconds = Number.isFinite(date) ? Math.max(0, (date - Date.now()) / 1000) : Number.NaN;
    }
    if (Number.isFinite(seconds) && seconds >= 0) {
      if (seconds > maximum) throw new PollError(`${label} asked to retry after ${seconds} s, above the ${maximum} s limit`);
      return seconds * 1000;
    }
  }
  return Math.min(30_000, initial * 2 ** attempt);
}

async function requestWithRetries(label: string, retries: number, backoffMs: number, maxRetryAfterSeconds: number, operation: () => Promise<Response>): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    let response: Response;
    try {
      response = await operation();
    } catch {
      if (attempt >= retries) throw new PollError(`${label} failed because of a network or TLS error`);
      await Bun.sleep(Math.min(30_000, backoffMs * 2 ** attempt));
      continue;
    }
    const retryable = response.status === 429 || response.status >= 500;
    if (!retryable) return response;
    let delay: number;
    try {
      delay = retryDelay(response, attempt, backoffMs, maxRetryAfterSeconds, label);
    } catch (error) {
      await response.body?.cancel();
      throw error;
    }
    if (attempt >= retries) return response;
    await response.body?.cancel();
    await Bun.sleep(delay);
  }
}

async function responseJson(response: Response, label: string): Promise<JsonObject> {
  try {
    const body: unknown = await response.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error();
    return body as JsonObject;
  } catch {
    throw new PollError(`${label} returned a non-object JSON response`);
  }
}

async function discard(response: Response): Promise<void> {
  await response.body?.cancel();
}

interface PaginationTotals {
  totalPages: number | undefined;
  totalItems: number | undefined;
}

function paginationTotals(body: JsonObject): PaginationTotals {
  let pagination: unknown;
  if (body.parametros !== undefined) {
    if (!body.parametros || typeof body.parametros !== "object" || Array.isArray(body.parametros)) {
      throw new PollError("bank returned invalid parametros");
    }
    pagination = (body.parametros as JsonObject).paginacao;
  }
  if (pagination === undefined && body.paginacao !== undefined) pagination = body.paginacao;
  if (pagination === undefined || pagination === null) return { totalPages: undefined, totalItems: undefined };
  if (typeof pagination !== "object" || Array.isArray(pagination)) throw new PollError("bank returned invalid pagination");
  let totalPages: number | undefined;
  let totalItems: number | undefined;
  for (const [field, target] of [["quantidadeDePaginas", "totalPages"], ["quantidadeTotalDeItens", "totalItems"]] as const) {
    const value = (pagination as JsonObject)[field];
    if (value === undefined || value === null) continue;
    if ((typeof value !== "number" && typeof value !== "string") || !/^\d+$/.test(String(value))) {
      throw new PollError(`bank returned an invalid ${field}`);
    }
    const total = Number(value);
    if (!Number.isSafeInteger(total)) throw new PollError(`bank returned an invalid ${field}`);
    if (target === "totalPages") totalPages = total;
    else totalItems = total;
  }
  return { totalPages, totalItems };
}

function ingestCounts(body: JsonObject): IngestCounts {
  const counts = { created: body.created, duplicate: body.duplicate, rejected: body.rejected };
  for (const [name, value] of Object.entries(counts)) {
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
      throw new PollError(`DREX returned an invalid ${name} count`);
    }
  }
  return counts as IngestCounts;
}

async function loadStoredEnd(path: string): Promise<number> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readFile(path, "utf8"));
  } catch {
    throw new PollError("cannot read a valid state file; use --from for the first run");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || typeof (parsed as JsonObject).end !== "string") {
    throw new PollError("state file must have the shape {\"end\":\"RFC3339\"}");
  }
  return instant((parsed as JsonObject).end as string, "state end");
}

async function saveState(path: string, end: number): Promise<void> {
  const directory = dirname(path);
  const temporary = join(directory, `.${basename(path)}.${process.pid}.tmp`);
  try {
    await mkdir(directory, { recursive: true });
    await writeFile(temporary, `${JSON.stringify({ end: formatInstant(end) })}\n`, { mode: 0o600 });
    await rename(temporary, path);
  } catch {
    await rm(temporary, { force: true }).catch(() => {});
    throw new PollError("cannot write the state file");
  }
}

async function main(argv: string[]): Promise<void> {
  const startedAtMs = Date.now();
  const { values, dryRun } = flags(argv);
  const baseUrl = httpUrl(requiredSetting(values, "--base-url", "DREX_POLL_BASE_URL"), "--base-url");
  if (baseUrl.search || baseUrl.hash) throw new PollError("--base-url cannot contain a query or fragment; use DREX_POLL_QUERY");
  const tokenUrl = httpUrl(requiredSetting(values, "--token-url", "DREX_POLL_TOKEN_URL"), "--token-url");
  if (tokenUrl.search || tokenUrl.hash) throw new PollError("--token-url cannot contain a query or fragment; use DREX_POLL_TOKEN_QUERY");
  const clientId = requiredSetting(values, "--client-id", "DREX_POLL_CLIENT_ID");
  const clientSecret = await secretSetting("DREX_POLL_CLIENT_SECRET");
  const tokenAuth = setting(values, "--token-auth", "DREX_POLL_TOKEN_AUTH") ?? (clientSecret ? "basic" : "none");
  if (tokenAuth !== "basic" && tokenAuth !== "body" && tokenAuth !== "none") {
    throw new PollError("--token-auth must be basic, body or none");
  }
  if (tokenAuth !== "none" && !clientSecret) throw new PollError(`--token-auth ${tokenAuth} requires DREX_POLL_CLIENT_SECRET`);
  const webhookSecret = await secretSetting("DREX_POLL_WEBHOOK_URL");
  if (!webhookSecret) throw new PollError("DREX_POLL_WEBHOOK_URL or DREX_POLL_WEBHOOK_URL_FILE is required");
  const deliveryUrl = callbackUrl(webhookSecret);
  const scope = setting(values, "--scope", "DREX_POLL_SCOPE") ?? "pix.read";
  const pixPath = setting(values, "--pix-path", "DREX_POLL_PIX_PATH") ?? "/pix";
  if (!pixPath || pixPath.includes("?") || pixPath.includes("#")) throw new PollError("--pix-path must be a URL path without a query or fragment");
  baseUrl.pathname = `${baseUrl.pathname.replace(/\/+$/, "")}/${pixPath.replace(/^\/+/, "")}`;

  const pageSize = numberSetting(setting(values, "--page-size", "DREX_POLL_PAGE_SIZE"), 100, "--page-size", 1, 1000);
  const maxPages = numberSetting(setting(values, "--max-pages", "DREX_POLL_MAX_PAGES"), 10_000, "--max-pages", 1, 1_000_000);
  const retries = numberSetting(setting(values, "--retries", "DREX_POLL_RETRIES"), 4, "--retries", 0, 100);
  const backoffMs = numberSetting(setting(values, "--backoff-ms", "DREX_POLL_BACKOFF_MS"), 500, "--backoff-ms", 0, 60_000);
  const maxRetryAfterSeconds = numberSetting(setting(values, "--max-retry-after", "DREX_POLL_MAX_RETRY_AFTER"), 300, "--max-retry-after", 0, Number.MAX_SAFE_INTEGER);
  const windowHours = numberSetting(setting(values, "--window-hours", "DREX_POLL_WINDOW_HOURS"), 24, "--window-hours", 0.000001, 24 * 365, false);
  const windowMs = windowHours * 3_600_000;
  if (!Number.isSafeInteger(windowMs) || windowMs < 1) throw new PollError("--window-hours must produce a whole number of milliseconds");
  const overlapMinutes = numberSetting(setting(values, "--overlap-minutes", "DREX_POLL_OVERLAP_MINUTES"), 10, "--overlap-minutes", 0, 7 * 24 * 60, false);
  const overlapMs = overlapMinutes * 60_000;
  if (!Number.isSafeInteger(overlapMs)) throw new PollError("--overlap-minutes must produce a whole number of milliseconds");

  const statePath = setting(values, "--state", "DREX_POLL_STATE_FILE");
  const explicitFrom = setting(values, "--from", "DREX_POLL_FROM");
  if (!explicitFrom && !statePath) throw new PollError("use --from for a one-off run or --state to resume");
  const fromMs = explicitFrom !== undefined
    ? instant(explicitFrom, "--from")
    : await loadStoredEnd(statePath!) - overlapMs;
  const toValue = setting(values, "--to", "DREX_POLL_TO");
  const requestedToMs = toValue === undefined ? startedAtMs : instant(toValue, "--to");
  const toMs = Math.min(requestedToMs, startedAtMs);
  if (requestedToMs > startedAtMs) {
    console.error(`poll-pix: --to ${formatInstant(requestedToMs)} is in the future; capped at ${formatInstant(toMs)}`);
  }
  if (fromMs >= toMs) throw new PollError("--from (including overlap) must be earlier than --to");

  const tls = await tlsOptions(
    setting(values, "--cert", "DREX_POLL_CERT_FILE"),
    setting(values, "--key", "DREX_POLL_KEY_FILE"),
    setting(values, "--ca", "DREX_POLL_CA_FILE"),
  );
  const apiHeaderValues = await stringMap("DREX_POLL_HEADERS") ?? {};
  const tokenHeaderValues = await stringMap("DREX_POLL_TOKEN_HEADERS") ?? apiHeaderValues;
  const apiExtraHeaders = headers(apiHeaderValues, "DREX_POLL_HEADERS");
  const tokenExtraHeaders = headers(tokenHeaderValues, "DREX_POLL_TOKEN_HEADERS");
  const apiQuery = await stringMap("DREX_POLL_QUERY") ?? {};
  const tokenQuery = await stringMap("DREX_POLL_TOKEN_QUERY") ?? {};
  const reservedQuery: Record<string, true> = { inicio: true, fim: true, "paginacao.paginaAtual": true, "paginacao.itensPorPagina": true };
  for (const name of Object.keys(apiQuery)) {
    if (reservedQuery[name]) throw new PollError(`DREX_POLL_QUERY cannot override ${name}`);
  }

  let cachedToken: Token | undefined;
  async function accessToken(force = false): Promise<string> {
    const now = Date.now();
    if (!force && cachedToken && cachedToken.expiresAt > now) return cachedToken.value;
    const url = new URL(tokenUrl);
    for (const [name, value] of Object.entries(tokenQuery)) url.searchParams.set(name, value);
    const form = new URLSearchParams({ grant_type: "client_credentials" });
    if (tokenAuth !== "basic") form.set("client_id", clientId);
    if (tokenAuth === "body") form.set("client_secret", clientSecret!);
    if (scope) form.set("scope", scope);
    const requestHeaders = new Headers(tokenExtraHeaders);
    requestHeaders.set("Content-Type", "application/x-www-form-urlencoded");
    requestHeaders.set("Accept", "application/json");
    if (tokenAuth === "basic") requestHeaders.set("Authorization", `Basic ${Buffer.from(`${clientId}:${clientSecret!}`).toString("base64")}`);
    const response = await requestWithRetries("OAuth2 token request", retries, backoffMs, maxRetryAfterSeconds, () => fetch(url, {
      method: "POST",
      headers: requestHeaders,
      body: form,
      redirect: "error",
      ...(tls ? { tls } : {}),
    }));
    if (response.status < 200 || response.status >= 300) {
      const status = response.status;
      await discard(response);
      throw new PollError(`OAuth2 token request failed (HTTP ${status})`);
    }
    const body = await responseJson(response, "OAuth2 token endpoint");
    if (typeof body.access_token !== "string" || !body.access_token) throw new PollError("OAuth2 token endpoint returned no access_token");
    let lifetime = 300;
    if (body.expires_in !== undefined) {
      if ((typeof body.expires_in !== "number" && typeof body.expires_in !== "string") || !/^\d+(?:\.\d+)?$/.test(String(body.expires_in))) {
        throw new PollError("OAuth2 token endpoint returned an invalid expires_in");
      }
      lifetime = Number(body.expires_in);
      if (!Number.isFinite(lifetime) || lifetime < 0) throw new PollError("OAuth2 token endpoint returned an invalid expires_in");
    }
    const skew = Math.min(30, lifetime * 0.1);
    cachedToken = { value: body.access_token, expiresAt: now + Math.max(0, lifetime - skew) * 1000 };
    return cachedToken.value;
  }

  async function bankPage(page: number): Promise<Response> {
    const url = new URL(baseUrl);
    url.searchParams.set("inicio", formatInstant(currentFrom));
    url.searchParams.set("fim", formatInstant(currentTo));
    url.searchParams.set("paginacao.paginaAtual", String(page));
    url.searchParams.set("paginacao.itensPorPagina", String(pageSize));
    for (const [name, value] of Object.entries(apiQuery)) url.searchParams.set(name, value);
    for (let authentication = 0; authentication < 2; authentication++) {
      const token = await accessToken(authentication === 1);
      const requestHeaders = new Headers(apiExtraHeaders);
      requestHeaders.set("Accept", "application/json");
      requestHeaders.set("Authorization", `Bearer ${token}`);
      const response = await requestWithRetries("bank GET /pix", retries, backoffMs, maxRetryAfterSeconds, () => fetch(url, {
        headers: requestHeaders,
        redirect: "error",
        ...(tls ? { tls } : {}),
      }));
      if (response.status === 401 && authentication === 0) {
        await discard(response);
        cachedToken = undefined;
        continue;
      }
      return response;
    }
    throw new PollError("bank GET /pix re-authentication failed");
  }

  async function deliver(pix: unknown[]): Promise<IngestCounts> {
    const response = await requestWithRetries("DREX delivery", retries, backoffMs, maxRetryAfterSeconds, () => fetch(deliveryUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify({ pix }),
      redirect: "error",
    }));
    if (response.status < 200 || response.status >= 300) {
      const status = response.status;
      await discard(response);
      throw new PollError(`DREX delivery failed (HTTP ${status})`);
    }
    return ingestCounts(await responseJson(response, "DREX"));
  }

  let currentFrom = 0;
  let currentTo = 0;
  async function pollWindow(): Promise<WindowResult> {
    const total: WindowResult = { created: 0, duplicate: 0, rejected: 0, pages: 0, pix: 0 };
    for (let page = 0; ; page++) {
      if (page >= maxPages) throw new PollError(`bank pagination exceeded --max-pages (${maxPages})`);
      const response = await bankPage(page);
      if (response.status < 200 || response.status >= 300) {
        const status = response.status;
        await discard(response);
        throw new PollError(`bank GET /pix failed (HTTP ${status})`);
      }
      const body = await responseJson(response, "bank GET /pix");
      if (!Array.isArray(body.pix) || body.pix.length > 1000) throw new PollError("bank GET /pix returned no valid pix array");
      const pix = body.pix;
      const { totalPages, totalItems } = paginationTotals(body);
      total.pages++;
      total.pix += pix.length;
      if (!dryRun) {
        const counts = await deliver(pix);
        total.created += counts.created;
        total.duplicate += counts.duplicate;
        total.rejected += counts.rejected;
      }
      if (pix.length === 0 || (totalPages !== undefined && page + 1 >= totalPages)
        || (totalPages === undefined && totalItems !== undefined && total.pix >= totalItems)) return total;
    }
  }

  let hasRejectedItems = false;
  for (let cursor = fromMs; cursor < toMs;) {
    const end = Math.min(toMs, cursor + windowMs);
    currentFrom = cursor;
    currentTo = end;
    const result = await pollWindow();
    if (!dryRun && statePath) await saveState(statePath, end);
    if (dryRun) {
      console.log(`window from=${formatInstant(cursor)} to=${formatInstant(end)} dry-run pages=${result.pages} pix=${result.pix}`);
    } else {
      console.log(`window from=${formatInstant(cursor)} to=${formatInstant(end)} created=${result.created} duplicate=${result.duplicate} rejected=${result.rejected}`);
    }
    if (result.rejected > 0) {
      console.error(`poll-pix: ${result.rejected} item(s) rejected by DREX in window ${formatInstant(cursor)}..${formatInstant(end)}`);
      hasRejectedItems = true;
    }
    cursor = end;
  }
  if (hasRejectedItems) process.exitCode = 2;
}

const argv = Bun.argv.slice(2);
if (argv.includes("--help")) {
  console.log(USAGE);
} else {
  try {
    await main(argv);
  } catch (error) {
    const message = error instanceof PollError ? error.message : "unexpected internal error";
    console.error(`poll-pix: ${message}`);
    process.exitCode = 1;
  }
}
