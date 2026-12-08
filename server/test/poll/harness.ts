import { afterEach } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { createApp } from "../../src/server.ts";
import type { Account, Owner, PixRow } from "../../src/types.ts";

export const POLL_SECRET = "poll-client-secret-never-print";
export const POLL_HEADER_SECRET = "poll-header-secret-never-print";
export const POLL_QUERY_SECRET = "poll-query-secret-never-print";
const ROOT = "/fast/scratch/drex/poller";
const SERVER_ROOT = resolve(import.meta.dir, "../..");
mkdirSync(join(ROOT, "tmp"), { recursive: true });

export interface PixRequest {
  page: number;
  pageSize: number;
  from: string;
  to: string;
  query: URLSearchParams;
  authorization: string | null;
}

export interface TokenRequest {
  authorization: string | null;
  form: Record<string, string>;
}

interface BankOptions {
  rejectFirstToken?: boolean;
  omitPageCount?: boolean;
  maxWindowMs?: number;
  firstPageStatus?: number;
  retryAfter?: string;
  pageCap?: number;
  omitTotalItems?: boolean;
  requiredHeader?: { name: string; value: string };
  requiredQuery?: { name: string; value: string };
  tokenAuth?: "basic" | "body" | "none";
}

export interface StandInBank {
  baseUrl: string;
  tokenUrl: string;
  requests: PixRequest[];
  tokenRequests: TokenRequest[];
  tokenCalls: number;
  unauthorizedResponses: number;
}

interface DrexOptions { failDeliveries?: Set<number> }
export interface InProcessDrex {
  directory: string;
  baseUrl: string;
  webhookBase: string;
  ingestToken: string;
  deliveries: number;
  rows(): PixRow[];
}

const cleanups: (() => Promise<void> | void)[] = [];
afterEach(async () => {
  while (cleanups.length) await cleanups.pop()!();
});

function utcIdStamp(value: string): string {
  return value.slice(0, 16).replace(/[-:T]/g, "");
}

export function pixItem(index: number, horario: string, extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    endToEndId: `E18236120${utcIdStamp(horario)}${index.toString(36).padStart(11, "0")}`,
    valor: "10.00",
    horario,
    txid: `txid-poll-${index}`,
    ...extra,
  };
}

export function startBank(initialItems: Record<string, unknown>[] = [], options: BankOptions = {}): StandInBank {
  const items = initialItems;
  let tokenCalls = 0;
  let pageCalls = 0;
  const requests: PixRequest[] = [];
  const tokenRequests: TokenRequest[] = [];
  const bank: StandInBank = {
    baseUrl: "",
    tokenUrl: "",
    requests,
    tokenRequests,
    tokenCalls: 0,
    unauthorizedResponses: 0,
  };
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    async fetch(request) {
      const url = new URL(request.url);
      if (request.method === "POST" && url.pathname === "/oauth/token") {
        tokenCalls++;
        bank.tokenCalls = tokenCalls;
        const authorization = request.headers.get("authorization");
        const formData = await request.formData();
        const form: Record<string, string> = {};
        for (const [name, value] of formData.entries()) if (typeof value === "string") form[name] = value;
        tokenRequests.push({ authorization, form });
        const expectedForm: Record<string, string> = { grant_type: "client_credentials", scope: "pix.read" };
        let expectedAuthorization: string | null = null;
        const mode = options.tokenAuth ?? "basic";
        if (mode === "basic") {
          expectedAuthorization = `Basic ${Buffer.from(`poll-client:${POLL_SECRET}`).toString("base64")}`;
        } else {
          expectedForm.client_id = "poll-client";
          if (mode === "body") expectedForm.client_secret = POLL_SECRET;
        }
        const receivedFields = Object.entries(form).sort(([left], [right]) => left.localeCompare(right));
        const expectedFields = Object.entries(expectedForm).sort(([left], [right]) => left.localeCompare(right));
        if (authorization !== expectedAuthorization || JSON.stringify(receivedFields) !== JSON.stringify(expectedFields)) {
          return Response.json({ error: "invalid_request" }, { status: 400 });
        }
        return Response.json({ access_token: `stand-in-access-token-${tokenCalls}`, token_type: "Bearer", expires_in: 3600 });
      }
      if (request.method === "GET" && url.pathname === "/v2/pix") {
        pageCalls++;
        if (options.firstPageStatus !== undefined && pageCalls === 1) {
          return new Response("rate limited", { status: options.firstPageStatus, headers: { "Retry-After": options.retryAfter ?? "0" } });
        }
        if (options.requiredHeader && request.headers.get(options.requiredHeader.name) !== options.requiredHeader.value) {
          return Response.json({ error: "missing_header" }, { status: 400 });
        }
        if (options.requiredQuery && url.searchParams.get(options.requiredQuery.name) !== options.requiredQuery.value) {
          return Response.json({ error: "missing_query" }, { status: 400 });
        }
        const token = request.headers.get("authorization");
        if (options.rejectFirstToken && token === "Bearer stand-in-access-token-1") {
          bank.unauthorizedResponses++;
          return Response.json({ error: "expired_token" }, { status: 401 });
        }
        if (token !== `Bearer stand-in-access-token-${tokenCalls}`) return Response.json({ error: "invalid_token" }, { status: 401 });
        const from = url.searchParams.get("inicio");
        const to = url.searchParams.get("fim");
        const page = Number(url.searchParams.get("paginacao.paginaAtual"));
        const pageSize = Number(url.searchParams.get("paginacao.itensPorPagina"));
        const fromMs = from ? Date.parse(from) : Number.NaN;
        const toMs = to ? Date.parse(to) : Number.NaN;
        if (!from || !to || !Number.isFinite(fromMs) || !Number.isFinite(toMs) || fromMs > toMs
          || !Number.isInteger(page) || page < 0 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 1000
          || (options.maxWindowMs !== undefined && toMs - fromMs > options.maxWindowMs)) {
          return Response.json({ error: "PixConsultaInvalida" }, { status: 400 });
        }
        requests.push({ page, pageSize, from, to, query: new URLSearchParams(url.searchParams), authorization: token });
        const selected = items.filter((item) => {
          const timestamp = Date.parse(String(item.horario));
          return timestamp >= fromMs && timestamp <= toMs;
        });
        const effectivePageSize = Math.min(pageSize, options.pageCap ?? pageSize);
        const totalPages = Math.ceil(selected.length / effectivePageSize);
        const pagination: Record<string, unknown> = {
          paginaAtual: page,
          itensPorPagina: effectivePageSize,
        };
        if (!options.omitPageCount) pagination.quantidadeDePaginas = totalPages;
        if (!options.omitTotalItems) pagination.quantidadeTotalDeItens = selected.length;
        return Response.json({
          parametros: { inicio: from, fim: to, paginacao: pagination },
          pix: selected.slice(page * effectivePageSize, (page + 1) * effectivePageSize),
        });
      }
      return Response.json({ error: "not_found" }, { status: 404 });
    },
  });
  bank.baseUrl = `http://127.0.0.1:${server.port}/v2`;
  bank.tokenUrl = `http://127.0.0.1:${server.port}/oauth/token`;
  cleanups.push(() => server.stop(true));
  return bank;
}

export async function startDrex(options: DrexOptions = {}): Promise<InProcessDrex> {
  const directory = mkdtempSync(join(ROOT, "drex-"));
  const app = createApp({ dbPath: join(directory, "drex.db") });
  let deliveries = 0;
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    maxRequestBodySize: 2 * 1024 * 1024,
    async fetch(request) {
      if (request.method === "POST" && /^\/v1\/hooks\/[^/]+\/pix$/.test(new URL(request.url).pathname)) {
        deliveries++;
        if (options.failDeliveries?.has(deliveries)) return Response.json({ error: "injected_failure" }, { status: 500 });
      }
      return app.fetch(request);
    },
  });
  const baseUrl = `http://127.0.0.1:${server.port}`;
  async function api<T>(path: string, body: unknown, token?: string): Promise<T> {
    const response = await fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error(`test DREX setup failed: ${response.status}`);
    return response.json() as Promise<T>;
  }
  const createdOwner = await api<{ owner: Owner; token: string }>("/v1/owners", { document: "12345678909", name: "PESSOA FICTICIA" });
  const createdAccount = await api<{ account: Account; ingest_token: string }>("/v1/accounts", {
    ispb: "18236120",
    branch: "0001",
    number: "1234567-8",
    holder_document: "12345678909",
    connector: "api",
  }, createdOwner.token);
  const result: InProcessDrex = {
    directory,
    baseUrl,
    webhookBase: `${baseUrl}/v1/hooks/${createdAccount.ingest_token}`,
    ingestToken: createdAccount.ingest_token,
    deliveries: 0,
    rows: () => app.store.db.query("SELECT * FROM pix ORDER BY occurred_at, e2e_id").all() as PixRow[],
  };
  Object.defineProperty(result, "deliveries", { get: () => deliveries });
  cleanups.push(async () => {
    await server.stop(true);
    app.store.close();
    rmSync(directory, { recursive: true, force: true });
  });
  return result;
}

export interface PollRun {
  code: number;
  stdout: string;
  stderr: string;
}

export interface PollEndpoints {
  baseUrl?: string;
  tokenUrl?: string;
  webhookUrl?: string;
}

export async function runPoller(bank: StandInBank, drex: InProcessDrex, args: string[], environment: Record<string, string> = {}, webhookSuffix = false, endpoints: PollEndpoints = {}): Promise<PollRun> {
  const env: Record<string, string> = { ...process.env } as Record<string, string>;
  for (const key of Object.keys(env)) if (key.startsWith("DREX_POLL_")) delete env[key];
  Object.assign(env, {
    DREX_POLL_CLIENT_SECRET: POLL_SECRET,
    DREX_POLL_WEBHOOK_URL: endpoints.webhookUrl ?? `${drex.webhookBase}${webhookSuffix ? "/pix" : ""}`,
    TMPDIR: join(ROOT, "tmp"),
    ...environment,
  });
  const child = Bun.spawn({
    cmd: [process.execPath, "scripts/poll-pix.ts", "--base-url", endpoints.baseUrl ?? bank.baseUrl, "--token-url", endpoints.tokenUrl ?? bank.tokenUrl, "--client-id", "poll-client", ...args],
    cwd: SERVER_ROOT,
    env,
    stdout: "pipe",
    stderr: "pipe",
  });
  const [code, stdout, stderr] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  return { code, stdout, stderr };
}

export function outputLines(run: PollRun): string[] {
  return run.stdout.trim().split("\n").filter(Boolean);
}
